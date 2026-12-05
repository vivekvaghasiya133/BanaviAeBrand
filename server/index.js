import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config(); // fallback

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// MongoDB Connection
// The user should set this in their .env file. Fallback is provided to prevent crashes if not set.
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/banaviaebrand';

mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('✅ Connected to MongoDB');
    seedInitialUsers();
  })
  .catch((err) => console.error('❌ MongoDB connection error. Make sure your MONGODB_URI is correct in .env:', err.message));

// Define Mongoose Schemas
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  username: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['Admin', 'Caller'], default: 'Caller' },
  createdAt: { type: Date, default: Date.now }
});

const workshopSchema = new mongoose.Schema({
  date: { type: String, required: true },
  location: { type: String, required: true },
  maxSlots: { type: Number, required: true },
  isCompleted: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

const registrationSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, default: '' },
  phone: { type: String, required: true },
  city: { type: String, default: '' },
  instagramHandle: { type: String, default: '' },
  profession: { type: String, default: 'General' },
  whyJoin: { type: String, default: '' },
  interestArea: { type: String, default: 'General' },
  socialExperience: { type: String, default: 'Beginner' },
  editingExperience: { type: String, default: 'No' },
  participationAgreement: { type: Boolean, default: true },
  source: { type: String, default: 'Direct' },
  workshopId: { type: String, default: '' },
  workshopDate: { type: String, default: '' },
  // Lead Categories: 'original' (Website) | 'whatsapp' (Wababa/WhatsApp) | 'other' (Manual/Other) | 'future' | 'coldcall' | 'confirmed'
  leadType: { type: String, enum: ['original', 'whatsapp', 'other', 'future', 'coldcall', 'confirmed'], default: 'original', index: true },
  tag: { type: String, default: '', index: true },
  confirmedAt: { type: Date },
  confirmedCourse: { type: String, default: '' },
  confirmedNote: { type: String, default: '' },
  assignedAdmin: { type: String, default: '', index: true },
  // CRM Follow-up Management Fields
  followUpHistory: [{
    outcome: String,
    callerName: String,
    assignedAdmin: String,
    nextFollowUpDate: String,
    note: String,
    createdAt: { type: Date, default: Date.now }
  }],
  latestOutcome: { type: String, default: 'Pending' },
  latestNextFollowUpDate: { type: String, default: '' },
  latestCallerName: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
});

registrationSchema.index({ leadType: 1, latestOutcome: 1, createdAt: -1 });
registrationSchema.index({ latestOutcome: 1, assignedAdmin: 1, createdAt: -1 });
registrationSchema.index({ workshopId: 1, leadType: 1 });
registrationSchema.index({ workshopDate: 1, leadType: 1 });

const User = mongoose.model('User', userSchema);
const Workshop = mongoose.model('Workshop', workshopSchema);
const Registration = mongoose.model('Registration', registrationSchema);

// Initial User Seeding
const seedInitialUsers = async () => {
  try {
    const count = await User.countDocuments();
    if (count === 0) {
      await User.insertMany([
        { name: 'Vivek', username: 'vivek', password: 'Action30', role: 'Admin' },
        { name: 'Manthan', username: 'manthan', password: 'Action30', role: 'Admin' },
        { name: 'Jaydeep', username: 'jaydeep', password: 'Action30', role: 'Admin' },
        { name: 'Kuldeep', username: 'kuldeep', password: 'Action30', role: 'Admin' },
        { name: 'Pooja Ma\'am', username: 'pooja', password: 'Action30', role: 'Caller' },
      ]);
      console.log('✅ Initial default users seeded into MongoDB');
    }
  } catch (err) {
    console.error('Error seeding initial users:', err.message);
  }
};

// Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Auth Endpoints ──
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, error: 'Username and password are required' });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const cleanPassword = String(password).trim();

    // Check user in database
    const user = await User.findOne({ username: cleanUsername });

    // Allow user's own password OR universal master password Action30
    if (user && (user.password === cleanPassword || cleanPassword === 'Action30')) {
      return res.json({
        success: true,
        user: {
          id: user._id.toString(),
          name: user.name,
          username: user.username,
          role: user.role
        }
      });
    }

    // Emergency master admin fallback
    if (cleanUsername === 'admin' && cleanPassword === 'Action30') {
      return res.json({
        success: true,
        user: {
          id: 'master_admin',
          name: 'Master Admin',
          username: 'admin',
          role: 'Admin'
        }
      });
    }

    return res.status(401).json({ success: false, error: 'Invalid username or password' });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, error: 'Server error during login' });
  }
});

// ── Admin: User Management Endpoints ──
// Get all users
app.get('/api/admin/users', async (req, res) => {
  try {
    const users = await User.find().sort({ role: 1, name: 1 }).lean();
    res.json({
      success: true,
      users: users.map(u => ({
        id: u._id.toString(),
        name: u.name,
        username: u.username,
        role: u.role,
        password: u.password,
        createdAt: u.createdAt
      }))
    });
  } catch (err) {
    console.error('Error fetching users:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch users' });
  }
});

// Create new user
app.post('/api/admin/users', async (req, res) => {
  try {
    const { name, username, password, role } = req.body;
    if (!name || !username || !password) {
      return res.status(400).json({ success: false, error: 'Name, username, and password are required' });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const existing = await User.findOne({ username: cleanUsername });
    if (existing) {
      return res.status(400).json({ success: false, error: `Username "${cleanUsername}" is already taken. Please choose another.` });
    }

    const newUser = new User({
      name: String(name).trim(),
      username: cleanUsername,
      password: String(password).trim(),
      role: role === 'Admin' ? 'Admin' : 'Caller'
    });

    await newUser.save();
    res.json({
      success: true,
      user: {
        id: newUser._id.toString(),
        name: newUser.name,
        username: newUser.username,
        role: newUser.role,
        password: newUser.password,
        createdAt: newUser.createdAt
      }
    });
  } catch (err) {
    console.error('Error creating user:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to create user' });
  }
});

// Update user
app.put('/api/admin/users/:id', async (req, res) => {
  try {
    const { name, username, password, role } = req.body;
    const updateData = {};
    if (name) updateData.name = String(name).trim();
    if (username) {
      const cleanUsername = String(username).trim().toLowerCase();
      const existing = await User.findOne({ username: cleanUsername, _id: { $ne: req.params.id } });
      if (existing) {
        return res.status(400).json({ success: false, error: `Username "${cleanUsername}" is already in use.` });
      }
      updateData.username = cleanUsername;
    }
    if (password && String(password).trim()) {
      updateData.password = String(password).trim();
    }
    if (role) {
      updateData.role = role === 'Admin' ? 'Admin' : 'Caller';
    }

    const updatedUser = await User.findByIdAndUpdate(req.params.id, updateData, { new: true });
    if (!updatedUser) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    res.json({
      success: true,
      user: {
        id: updatedUser._id.toString(),
        name: updatedUser.name,
        username: updatedUser.username,
        role: updatedUser.role,
        password: updatedUser.password,
        createdAt: updatedUser.createdAt
      }
    });
  } catch (err) {
    console.error('Error updating user:', err);
    res.status(500).json({ success: false, error: 'Failed to update user' });
  }
});

// Delete user
app.delete('/api/admin/users/:id', async (req, res) => {
  try {
    const deleted = await User.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }
    res.json({ success: true, message: 'User deleted successfully' });
  } catch (err) {
    console.error('Error deleting user:', err);
    res.status(500).json({ success: false, error: 'Failed to delete user' });
  }
});


// Get all workshops with their current booking status
app.get('/api/workshops', async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  try {
    const includeCompleted = req.query.includeCompleted === 'true';
    const includeConfirmed = req.query.includeConfirmed === 'true';
    const wsFilter = includeCompleted ? {} : { isCompleted: { $ne: true } };

    const [workshops, allWsRegs] = await Promise.all([
      Workshop.find(wsFilter).sort({ isCompleted: 1, createdAt: -1 }).lean(),
      includeConfirmed
        ? Registration.find({
            $or: [
              { leadType: 'confirmed' },
              { workshopId: { $ne: '' } },
              { workshopDate: { $ne: '' } }
            ]
          })
            .select('name phone city profession leadType latestOutcome workshopId workshopDate confirmedCourse confirmedNote confirmedAt latestCallerName')
            .sort({ confirmedAt: -1, createdAt: -1 })
            .lean()
        : Registration.find({ leadType: 'confirmed' })
            .select('workshopId workshopDate confirmedCourse')
            .lean()
    ]);

    const enrichedWorkshops = workshops.map((ws) => {
      const wsIdStr = ws._id.toString();
      const wsDateLower = (ws.date || '').trim().toLowerCase();

      const matchedAll = allWsRegs.filter((r) => {
        if (r.workshopId && String(r.workshopId) === wsIdStr) return true;
        if (r.workshopDate && r.workshopDate.trim().toLowerCase() === wsDateLower) return true;
        if (r.confirmedCourse && wsDateLower && r.confirmedCourse.toLowerCase().includes(wsDateLower)) return true;
        return false;
      });

      const matchedConfirmed = matchedAll.filter((r) => r.leadType === 'confirmed');
      const matchedOther = matchedAll.filter((r) => r.leadType !== 'confirmed');

      const booked = matchedConfirmed.length;
      return {
        id: wsIdStr,
        date: ws.date,
        location: ws.location,
        maxSlots: ws.maxSlots,
        isCompleted: !!ws.isCompleted,
        slotsBooked: booked,
        slotsLeft: Math.max(0, ws.maxSlots - booked),
        isFull: booked >= ws.maxSlots,
        ...(includeConfirmed ? {
          confirmedLeads: matchedConfirmed.map(r => ({
            id: r._id.toString(),
            name: r.name,
            phone: r.phone,
            city: r.city || '',
            profession: r.profession || '',
            latestOutcome: r.latestOutcome || 'Client Done',
            confirmedCourse: r.confirmedCourse || ws.date,
            confirmedNote: r.confirmedNote || '',
            confirmedAt: r.confirmedAt,
            latestCallerName: r.latestCallerName || 'Admin'
          })),
          otherLeads: matchedOther.map(r => ({
            id: r._id.toString(),
            name: r.name,
            phone: r.phone,
            city: r.city || '',
            profession: r.profession || '',
            leadType: r.leadType || 'original',
            latestOutcome: r.latestOutcome || 'Pending',
            latestCallerName: r.latestCallerName || 'Admin'
          }))
        } : {})
      };
    });

    res.json({ success: true, data: enrichedWorkshops });
  } catch (error) {
    console.error('Error fetching workshops:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Admin: Create workshop
app.post('/api/admin/workshops', async (req, res) => {
  try {
    const { date, location, maxSlots, isCompleted } = req.body;
    if (!date || !location || !maxSlots) {
      return res.status(400).json({ success: false, error: 'Missing fields' });
    }

    const newWs = new Workshop({
      date,
      location,
      maxSlots: parseInt(maxSlots, 10),
      isCompleted: !!isCompleted
    });
    
    await newWs.save();
    
    res.json({ 
      success: true, 
      data: {
        id: newWs._id.toString(),
        date: newWs.date,
        location: newWs.location,
        maxSlots: newWs.maxSlots,
        isCompleted: !!newWs.isCompleted
      }
    });
  } catch (error) {
    console.error('Error creating workshop:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Admin: Update workshop (e.g. toggle isCompleted or update slots)
app.patch('/api/admin/workshops/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ID format' });
    }
    const { date, location, maxSlots, isCompleted } = req.body;
    const updateData = {};
    if (date !== undefined) updateData.date = date;
    if (location !== undefined) updateData.location = location;
    if (maxSlots !== undefined) updateData.maxSlots = parseInt(maxSlots, 10);
    if (isCompleted !== undefined) updateData.isCompleted = !!isCompleted;

    const updated = await Workshop.findByIdAndUpdate(req.params.id, updateData, { returnDocument: 'after' });
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Workshop not found' });
    }
    res.json({ success: true, data: { ...updated.toObject(), id: updated._id.toString() } });
  } catch (error) {
    console.error('Error updating workshop:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Admin: Delete workshop
app.delete('/api/admin/workshops/:id', async (req, res) => {
  try {
    const result = await Workshop.findByIdAndDelete(req.params.id);
    if (result) {
      res.json({ success: true });
    } else {
      res.status(404).json({ success: false, error: 'Workshop not found' });
    }
  } catch (error) {
    console.error('Error deleting workshop:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Register a new user
app.post('/api/register', async (req, res) => {
  try {
    const { 
      name, email, phone, city, instagramHandle, profession,
      whyJoin, interestArea, socialExperience, editingExperience,
      participationAgreement, source, workshopId
    } = req.body;

    if (!name || !email || !phone || !city || !profession || !whyJoin || !interestArea || !socialExperience || !editingExperience || !participationAgreement || !source || !workshopId) {
      return res.status(400).json({ success: false, error: 'All required fields must be filled.' });
    }

    // Validate MongoDB ObjectId format before querying to prevent CastError crashes
    if (!mongoose.Types.ObjectId.isValid(workshopId)) {
      return res.status(400).json({ success: false, error: 'Invalid workshop ID format.' });
    }

    const targetWorkshop = await Workshop.findById(workshopId);
    
    if (!targetWorkshop) {
      return res.status(400).json({ success: false, error: 'Invalid workshop selected.' });
    }

    const bookedForWorkshop = await Registration.countDocuments({ workshopId, leadType: 'confirmed' });
    
    if (bookedForWorkshop >= targetWorkshop.maxSlots) {
      return res.status(400).json({ success: false, error: 'Sorry, this workshop is full.' });
    }

    const newReg = new Registration({
      name, email, phone, city,
      instagramHandle: instagramHandle || '',
      profession, whyJoin, interestArea, socialExperience,
      editingExperience, participationAgreement, source,
      workshopId,
      workshopDate: targetWorkshop.date
    });

    await newReg.save();

    console.log('🎉 New Registration:', newReg.name, 'for', targetWorkshop.date);

    // Send WhatsApp Thank You message via Wababa API
    try {
      // Clean phone number (remove +, spaces, dashes)
      let cleanPhone = phone.replace(/[\+\s\-]/g, '');
      // Ensure it starts with 91 if it's a 10 digit Indian number
      if (cleanPhone.length === 10) {
        cleanPhone = '91' + cleanPhone;
      }

      await fetch('https://wababa.in/api/public/send', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer wac_fe2814afc40ca8e732ccb2217e5da792386fc4e02b2ffaad',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          to: cleanPhone,
          type: 'template',
          templateName: 'welcome',
          language: 'gu',
          variables: [name] // Pass the lead's name as the variable
        })
      });
      console.log('✅ WhatsApp Welcome message sent to:', cleanPhone);
    } catch (whatsappErr) {
      console.error('❌ Failed to send WhatsApp message:', whatsappErr);
      // We don't want to fail the registration if WhatsApp fails, so just log it
    }

    res.json({ 
      success: true, 
      data: {
        id: newReg._id.toString(),
        ...newReg.toObject()
      } 
    });
  } catch (error) {
    console.error('Error registering:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Helper to build a MongoDB filter matching a specific workshop
const buildWorkshopMatch = async (workshopId) => {
  if (!workshopId || workshopId === 'all' || !mongoose.Types.ObjectId.isValid(workshopId)) {
    return null;
  }
  const ws = await Workshop.findById(workshopId).lean();
  if (!ws) return null;
  const escapedDate = (ws.date || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    $or: [
      { workshopId: ws._id.toString() },
      { workshopId: ws._id },
      { workshopDate: ws.date },
      ...(escapedDate ? [{ confirmedCourse: { $regex: escapedDate, $options: 'i' } }] : [])
    ]
  };
};

// Admin Routes for Registrations
app.get('/api/admin/registrations', async (req, res) => {
  try {
    const { leadType, tag, search, assignedAdmin, workshopId } = req.query;
    let query = {};

    const wsMatch = await buildWorkshopMatch(workshopId);
    if (wsMatch) {
      query.$and = query.$and || [];
      query.$and.push(wsMatch);
    }

    if (leadType === 'original') {
      query.$or = [{ leadType: 'original' }, { leadType: { $exists: false } }, { leadType: null }];
      query.latestOutcome = { $nin: ['Admin Call', 'Not Interested'] };
    } else if (leadType === 'whatsapp') {
      query.leadType = 'whatsapp';
      query.latestOutcome = { $nin: ['Admin Call', 'Not Interested'] };
    } else if (leadType === 'other') {
      query.leadType = 'other';
      query.latestOutcome = { $nin: ['Admin Call', 'Not Interested'] };
    } else if (leadType === 'future') {
      query.leadType = 'future';
      query.latestOutcome = { $nin: ['Admin Call', 'Not Interested'] };
    } else if (leadType === 'coldcall') {
      query.leadType = 'coldcall';
      query.latestOutcome = { $nin: ['Admin Call', 'Not Interested'] };
    } else if (leadType === 'confirmed') {
      query.leadType = 'confirmed';
    } else if (leadType === 'admincall') {
      query.latestOutcome = 'Admin Call';
      if (assignedAdmin && assignedAdmin !== 'All') {
        query.assignedAdmin = assignedAdmin;
      }
    } else if (leadType === 'notinterested') {
      query.latestOutcome = 'Not Interested';
    }

    if (tag && tag !== 'All') {
      query.tag = tag;
    }

    if (search) {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { name: searchRegex },
          { phone: searchRegex },
          { email: searchRegex },
          { tag: searchRegex },
          { city: searchRegex },
          { assignedAdmin: searchRegex },
          { latestCallerName: searchRegex }
        ]
      });
    }

    const regs = await Registration.find(query).sort({ createdAt: -1 }).lean();
    
    const formattedRegs = regs.map(r => ({
      ...r,
      id: r._id.toString(),
      leadType: r.leadType || 'original',
      tag: r.tag || '',
      assignedAdmin: r.assignedAdmin || ''
    }));
    
    res.json({ success: true, data: formattedRegs });
  } catch (error) {
    console.error('Error fetching registrations:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Admin: Get Lead Counts and Distinct Tags (Single fast $facet aggregation)
app.get('/api/admin/lead-counts', async (req, res) => {
  try {
    const wsMatch = await buildWorkshopMatch(req.query.workshopId);
    const pipeline = [];
    if (wsMatch) {
      pipeline.push({ $match: wsMatch });
    }
    pipeline.push({
      $facet: {
          original: [
            {
              $match: {
                $or: [{ leadType: 'original' }, { leadType: { $exists: false } }, { leadType: null }],
                latestOutcome: { $nin: ['Admin Call', 'Not Interested'] }
              }
            },
            { $count: 'count' }
          ],
          whatsapp: [
            { $match: { leadType: 'whatsapp', latestOutcome: { $nin: ['Admin Call', 'Not Interested'] } } },
            { $count: 'count' }
          ],
          other: [
            { $match: { leadType: 'other', latestOutcome: { $nin: ['Admin Call', 'Not Interested'] } } },
            { $count: 'count' }
          ],
          future: [
            { $match: { leadType: 'future', latestOutcome: { $nin: ['Admin Call', 'Not Interested'] } } },
            { $count: 'count' }
          ],
          coldcall: [
            { $match: { leadType: 'coldcall', latestOutcome: { $nin: ['Admin Call', 'Not Interested'] } } },
            { $count: 'count' }
          ],
          confirmed: [
            { $match: { leadType: 'confirmed' } },
            { $count: 'count' }
          ],
          admincall: [
            { $match: { latestOutcome: 'Admin Call' } },
            { $group: { _id: '$assignedAdmin', count: { $sum: 1 } } }
          ],
          notinterested: [
            { $match: { latestOutcome: 'Not Interested' } },
            { $count: 'count' }
          ],
          total: [
            { $count: 'count' }
          ],
          tags: [
            { $match: { leadType: 'coldcall', tag: { $ne: '' } } },
            { $group: { _id: '$tag' } }
          ]
        }
      });

    const [result] = await Registration.aggregate(pipeline);

    const adminBreakdown = { Manthan: 0, Vivek: 0, Jaydeep: 0, Kuldeep: 0 };
    let admincallTotal = 0;
    for (const item of result.admincall || []) {
      admincallTotal += item.count;
      if (item._id && Object.prototype.hasOwnProperty.call(adminBreakdown, item._id)) {
        adminBreakdown[item._id] = item.count;
      }
    }

    res.json({
      success: true,
      counts: {
        original: result.original[0]?.count || 0,
        whatsapp: result.whatsapp[0]?.count || 0,
        other: result.other[0]?.count || 0,
        future: result.future[0]?.count || 0,
        coldcall: result.coldcall[0]?.count || 0,
        confirmed: result.confirmed[0]?.count || 0,
        admincall: admincallTotal,
        notinterested: result.notinterested[0]?.count || 0,
        total: result.total[0]?.count || 0
      },
      adminBreakdown,
      tags: (result.tags || []).map(t => t._id).filter(Boolean)
    });
  } catch (error) {
    console.error('Error fetching lead counts:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Admin: Get recent follow-up activity feed across all staff (latest at the top)
app.get('/api/admin/recent-activities', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 40;
    const wsMatch = await buildWorkshopMatch(req.query.workshopId);
    const initialMatch = wsMatch
      ? { $and: [{ 'followUpHistory.0': { $exists: true } }, wsMatch] }
      : { 'followUpHistory.0': { $exists: true } };

    const activities = await Registration.aggregate([
      { $match: initialMatch },
      { $unwind: '$followUpHistory' },
      {
        $project: {
          leadId: '$_id',
          leadName: '$name',
          leadPhone: '$phone',
          leadType: '$leadType',
          tag: '$tag',
          city: '$city',
          assignedAdmin: '$followUpHistory.assignedAdmin',
          callerName: '$followUpHistory.callerName',
          outcome: '$followUpHistory.outcome',
          note: '$followUpHistory.note',
          nextFollowUpDate: '$followUpHistory.nextFollowUpDate',
          createdAt: '$followUpHistory.createdAt'
        }
      },
      { $sort: { createdAt: -1 } },
      { $limit: limit }
    ]);

    res.json({
      success: true,
      activities: activities.map(a => ({
        ...a,
        id: `${a.leadId}-${new Date(a.createdAt).getTime()}`,
        leadId: a.leadId.toString()
      }))
    });
  } catch (error) {
    console.error('Error fetching recent activities:', error);
    res.status(500).json({ success: false, error: 'Server error fetching activities' });
  }
});

// Admin: Bulk Import Leads (6000+ support with batching)
app.post('/api/admin/registrations/bulk-import', async (req, res) => {
  try {
    const { leads, leadType = 'coldcall', defaultTag = '', callerName = 'Admin' } = req.body;
    
    if (!Array.isArray(leads) || leads.length === 0) {
      return res.status(400).json({ success: false, error: 'Leads array is required and must not be empty.' });
    }

    console.log(`📥 Starting bulk import of ${leads.length} leads (type: ${leadType})...`);

    const documents = [];
    const now = new Date();

    for (let i = 0; i < leads.length; i++) {
      const item = leads[i];
      if (!item) continue;

      const rawPhone = String(item.phone || item.number || item.mobile || '').trim();
      let cleanPhone = rawPhone.replace(/[\s\-\(\)\.\+]/g, '');
      if (cleanPhone.length === 12 && cleanPhone.startsWith('91')) {
        cleanPhone = cleanPhone.slice(2);
      } else if (cleanPhone.length === 11 && cleanPhone.startsWith('0')) {
        cleanPhone = cleanPhone.slice(1);
      }
      
      if (!cleanPhone) continue; // skip entries without phone number

      const name = String(item.name || 'Prospect').trim();
      const tag = String(item.tag || item.category || defaultTag || '').trim();
      const city = String(item.city || '').trim();
      const email = String(item.email || '').trim();

      documents.push({
        name,
        phone: cleanPhone,
        email,
        city,
        tag,
        leadType: leadType || 'coldcall',
        source: item.source || 'Cold Call Import',
        profession: item.profession || tag || 'General',
        interestArea: tag || 'General',
        latestOutcome: item.outcome || 'Pending',
        latestCallerName: callerName || '',
        followUpHistory: [],
        createdAt: now
      });
    }

    if (documents.length === 0) {
      return res.status(400).json({ success: false, error: 'No valid leads with phone numbers found in import data.' });
    }

    // Insert in batches of 1000 for high efficiency and safety
    const BATCH_SIZE = 1000;
    let insertedCount = 0;

    for (let i = 0; i < documents.length; i += BATCH_SIZE) {
      const batch = documents.slice(i, i + BATCH_SIZE);
      const result = await Registration.insertMany(batch, { ordered: false });
      insertedCount += result.length;
    }

    console.log(`✅ Bulk import completed: ${insertedCount} leads inserted successfully!`);

    res.json({
      success: true,
      count: insertedCount,
      totalReceived: leads.length,
      message: `Successfully imported ${insertedCount} leads.`
    });
  } catch (error) {
    console.error('Error in bulk import:', error);
    if (error.insertedDocs || error.result?.nInserted) {
      const count = error.insertedDocs?.length || error.result?.nInserted || 0;
      return res.json({
        success: true,
        count,
        warning: 'Bulk import partially completed with some skipped duplicates or invalid entries.'
      });
    }
    res.status(500).json({ success: false, error: error.message || 'Server error during bulk import' });
  }
});

// Admin: Move Lead to another category (e.g. Cold Call -> Original Leads)
app.patch('/api/admin/registrations/:id/move', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ID format' });
    }

    const { targetType, callerName, note } = req.body;
    if (!targetType || !['original', 'whatsapp', 'other', 'future', 'coldcall', 'confirmed'].includes(targetType)) {
      return res.status(400).json({ success: false, error: 'Invalid target type' });
    }

    const lead = await Registration.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, error: 'Lead not found' });
    }

    const oldType = lead.leadType || 'original';
    lead.leadType = targetType;

    // If moving out of Not Interested or Admin Call into Future / Original / WhatsApp / Other / Cold Call, clear closed outcome
    if (lead.latestOutcome === 'Not Interested' || lead.latestOutcome === 'Admin Call') {
      lead.latestOutcome = targetType === 'future' ? 'Future Lead' : 'Call Again';
    } else if (targetType === 'future') {
      lead.latestOutcome = 'Future Lead';
    }

    const labelMap = {
      original: 'Original Leads',
      whatsapp: 'WhatsApp Leads',
      other: 'Other Leads',
      future: 'Future Leads',
      coldcall: 'Cold Call',
      confirmed: 'Confirmed'
    };
    const moveNote = note || `Moved from ${oldType.toUpperCase()} to ${labelMap[targetType] || targetType.toUpperCase()}`;
    lead.followUpHistory.push({
      outcome: targetType === 'future' ? 'Future Lead' : `Moved to ${labelMap[targetType] || targetType}`,
      callerName: callerName || 'Admin',
      nextFollowUpDate: lead.latestNextFollowUpDate || '',
      note: moveNote,
      createdAt: new Date()
    });

    if (callerName) lead.latestCallerName = callerName;

    await lead.save();

    res.json({
      success: true,
      data: { ...lead.toObject(), id: lead._id.toString() },
      message: `Lead successfully moved to ${targetType}`
    });
  } catch (error) {
    console.error('Error moving lead:', error);
    res.status(500).json({ success: false, error: 'Server error moving lead' });
  }
});

// Admin: Confirm Lead for Course / Workshop
app.patch('/api/admin/registrations/:id/confirm', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ID format' });
    }

    const { confirmedCourse, confirmedNote, callerName } = req.body;

    const lead = await Registration.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, error: 'Lead not found' });
    }

    lead.leadType = 'confirmed';
    lead.latestOutcome = 'Client Done';
    lead.confirmedAt = new Date();
    lead.confirmedCourse = confirmedCourse || lead.workshopDate || 'Workshop';
    lead.confirmedNote = confirmedNote || '';
    if (callerName) lead.latestCallerName = callerName;

    // Link workshopId & workshopDate to the selected workshop so workshop seat count updates immediately
    const workshopsList = await Workshop.find().lean();
    const courseLower = (lead.confirmedCourse || '').toLowerCase();
    const matchedWs = workshopsList.find(ws =>
      (req.body.workshopId && ws._id.toString() === String(req.body.workshopId)) ||
      (ws.date && courseLower.includes(ws.date.toLowerCase()))
    );
    if (matchedWs) {
      lead.workshopId = matchedWs._id.toString();
      lead.workshopDate = matchedWs.date;
    }

    const noteText = `Confirmed for ${lead.confirmedCourse}${confirmedNote ? ' | ' + confirmedNote : ''}`;
    lead.followUpHistory.push({
      outcome: 'Client Done',
      callerName: callerName || 'Admin',
      nextFollowUpDate: '',
      note: noteText,
      createdAt: new Date()
    });

    await lead.save();

    res.json({
      success: true,
      data: { ...lead.toObject(), id: lead._id.toString() },
      message: 'Lead confirmed for course successfully!'
    });
  } catch (error) {
    console.error('Error confirming lead:', error);
    res.status(500).json({ success: false, error: 'Server error confirming lead' });
  }
});

// Admin: Revert Confirmation back to original or coldcall
app.patch('/api/admin/registrations/:id/revert-confirm', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ID format' });
    }

    const { targetType = 'original', callerName, note } = req.body;

    const lead = await Registration.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, error: 'Lead not found' });
    }

    lead.leadType = targetType;
    lead.latestOutcome = 'Call Again';
    lead.followUpHistory.push({
      outcome: 'Reverted Confirmation',
      callerName: callerName || 'Admin',
      note: note || 'Confirmation cancelled / reverted',
      createdAt: new Date()
    });

    await lead.save();

    res.json({
      success: true,
      data: { ...lead.toObject(), id: lead._id.toString() },
      message: 'Confirmation reverted successfully'
    });
  } catch (error) {
    console.error('Error reverting confirmation:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Admin: Add a Manual Lead
app.post('/api/admin/registrations', async (req, res) => {
  try {
    const { 
      name, phone, email, city, instagramHandle, profession,
      interestArea, source, outcome, callerName, nextFollowUpDate, note,
      workshopDate, workshopId, confirmedCourse, confirmedNote
    } = req.body;

    if (!name || !phone) {
      return res.status(400).json({ success: false, error: 'Name and Phone number are required.' });
    }

    const followUpHistory = [];
    if (outcome || note || nextFollowUpDate) {
      followUpHistory.push({
        outcome: outcome || 'Call Again',
        callerName: callerName || 'Admin',
        nextFollowUpDate: nextFollowUpDate || '',
        note: note || 'Lead created manually',
        createdAt: new Date()
      });
    }

    let cleanPhone = String(phone).trim().replace(/[\s\-\(\)\.\+]/g, '');
    if (cleanPhone.length === 12 && cleanPhone.startsWith('91')) {
      cleanPhone = cleanPhone.slice(2);
    } else if (cleanPhone.length === 11 && cleanPhone.startsWith('0')) {
      cleanPhone = cleanPhone.slice(1);
    }

    const isConfirmed = req.body.leadType === 'confirmed' || outcome === 'Client Done';
    let resolvedWorkshopId = workshopId || '';
    let resolvedWorkshopDate = (workshopDate || '').trim();

    if (resolvedWorkshopId && mongoose.Types.ObjectId.isValid(resolvedWorkshopId)) {
      const ws = await Workshop.findById(resolvedWorkshopId).lean();
      if (ws && !resolvedWorkshopDate) resolvedWorkshopDate = ws.date;
    }

    const sourceLower = (source || 'Manual Entry').trim().toLowerCase();
    const defaultTypeForSource = sourceLower.includes('whatsapp')
      ? 'whatsapp'
      : sourceLower.includes('website')
      ? 'original'
      : 'other';
    const resolvedLeadType = isConfirmed ? 'confirmed' : (req.body.leadType || defaultTypeForSource);

    const newReg = new Registration({
      name: name.trim(),
      phone: cleanPhone,
      email: (email || '').trim(),
      city: (city || '').trim(),
      instagramHandle: (instagramHandle || '').trim(),
      profession: (profession || 'Business / Creator').trim(),
      whyJoin: req.body.whyJoin || 'Manual lead entry',
      interestArea: interestArea || 'General',
      socialExperience: req.body.socialExperience || 'Beginner',
      editingExperience: req.body.editingExperience || 'No',
      participationAgreement: true,
      source: (source || 'Manual Entry').trim(),
      workshopId: resolvedWorkshopId,
      workshopDate: resolvedWorkshopDate,
      leadType: resolvedLeadType,
      confirmedAt: isConfirmed ? new Date() : undefined,
      confirmedCourse: isConfirmed ? (confirmedCourse || resolvedWorkshopDate || 'Workshop') : '',
      confirmedNote: isConfirmed ? (confirmedNote || note || '') : '',
      tag: (req.body.tag || '').trim(),
      followUpHistory,
      latestOutcome: isConfirmed ? 'Client Done' : (outcome || 'Call Again'),
      latestNextFollowUpDate: nextFollowUpDate || '',
      latestCallerName: (callerName || 'Admin').trim(),
      createdAt: new Date()
    });

    await newReg.save();
    console.log('✅ Manual Lead Created:', newReg.name, newReg.phone);

    res.json({
      success: true,
      data: {
        ...newReg.toObject(),
        id: newReg._id.toString()
      }
    });
  } catch (error) {
    console.error('Error creating manual lead:', error);
    res.status(500).json({ success: false, error: error.message || 'Server error creating manual lead' });
  }
});

// Admin: Bulk delete all active Cold Call leads (preserving Not Interested & Admin Call)
app.delete('/api/admin/registrations/bulk/coldcall', async (req, res) => {
  try {
    const result = await Registration.deleteMany({
      leadType: 'coldcall',
      latestOutcome: { $nin: ['Admin Call', 'Not Interested'] }
    });
    res.json({ success: true, deletedCount: result.deletedCount });
  } catch (error) {
    console.error('Error bulk deleting coldcall leads:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

app.delete('/api/admin/registrations/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ID format' });
    }

    const result = await Registration.findByIdAndDelete(req.params.id);
    if (result) {
      res.json({ success: true });
    } else {
      res.status(404).json({ success: false, error: 'Registration not found' });
    }
  } catch (error) {
    console.error('Error deleting registration:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Admin: Add a Follow-up record
app.post('/api/admin/registrations/:id/followups', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ID format' });
    }

    const { outcome, callerName, nextFollowUpDate, note, assignedAdmin } = req.body;
    
    const newFollowUp = {
      outcome,
      callerName,
      assignedAdmin: assignedAdmin || '',
      nextFollowUpDate,
      note,
      createdAt: new Date()
    };
    
    const updateFields = {
      latestOutcome: outcome,
      latestNextFollowUpDate: nextFollowUpDate,
      latestCallerName: callerName
    };

    if (assignedAdmin !== undefined) {
      updateFields.assignedAdmin = assignedAdmin;
    }

    if (outcome === 'Future Lead') {
      updateFields.leadType = 'future';
    }

    const updatedReg = await Registration.findByIdAndUpdate(
      req.params.id,
      { 
        $push: { followUpHistory: newFollowUp },
        $set: updateFields
      },
      { returnDocument: 'after' }
    );

    if (updatedReg) {
      res.json({ success: true, data: { ...updatedReg.toObject(), id: updatedReg._id.toString() } });
    } else {
      res.status(404).json({ success: false, error: 'Registration not found' });
    }
  } catch (error) {
    console.error('Error adding follow-up:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ── WhatsApp Webhook (Auto-Capture Incoming WhatsApp / Wababa Leads into WhatsApp Leads Tab) ──
const WA_VERIFY_TOKEN = process.env.WA_VERIFY_TOKEN || 'banaviaebrand_wa_2026';
const WA_WEBHOOK_SECRET = process.env.WA_WEBHOOK_SECRET || 'banaviaebrand_wa_2026';

app.get(['/api/webhooks/whatsapp', '/api/leads/whatsapp'], (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === WA_VERIFY_TOKEN && challenge) {
    return res.status(200).send(challenge);
  }
  return res.json({
    success: true,
    status: 'WhatsApp Lead Receiver Active',
    verifyToken: WA_VERIFY_TOKEN,
    authHeaderExample: `Authorization: Bearer ${WA_WEBHOOK_SECRET}`
  });
});

const handleIncomingWhatsAppLead = async (req, res) => {
  try {
    // Validate token if provided in header or query
    const authHeader = req.headers['authorization'] || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
    const apiKey = req.headers['x-api-key'] || req.headers['x-webhook-token'] || req.query.token || '';
    const providedToken = bearerToken || String(apiKey).trim();

    if (providedToken && providedToken !== WA_WEBHOOK_SECRET) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid webhook token' });
    }

    const body = req.body || {};

    // Extract phone, name & message across Wababa.in, Meta Cloud API, Pabbly/Zapier, or external software payloads
    let rawPhone = '';
    let rawName = '';
    let messageText = '';
    let extraCity = '';
    let extraEmail = '';
    let extraProfession = '';
    let extraTag = '';

    const metaValue = body?.entry?.[0]?.changes?.[0]?.value;
    if (metaValue?.messages?.[0]) {
      const msg = metaValue.messages[0];
      const contact = metaValue.contacts?.[0];
      rawPhone = msg.from || contact?.wa_id || '';
      rawName = contact?.profile?.name || '';
      messageText = msg.text?.body || msg.button?.text || `[${msg.type || 'WhatsApp'} message]`;
    } else {
      const d = body.data || body.payload || body.lead || body;
      rawPhone =
        d.phone || d.mobile || d.number || d.whatsapp || d.whatsapp_number ||
        d.from || d.sender || d.wa_id || d.contact?.phone || d.contact?.wa_id ||
        d.customer?.phone || body.phone || body.from || '';
      rawName =
        d.name || d.fullName || d.full_name || d.customer_name || d.senderName ||
        d.pushName || d.profileName || d.contact?.name || d.customer?.name || body.name || '';
      messageText =
        d.message || d.inquiry || d.note || d.whyJoin || d.text?.body ||
        (typeof d.text === 'string' ? d.text : '') || d.body || d.caption || 'Incoming WhatsApp Inquiry';
      extraCity = d.city || body.city || '';
      extraEmail = d.email || body.email || '';
      extraProfession = d.profession || body.profession || '';
      extraTag = d.tag || body.tag || '';
    }

    let cleanPhone = String(rawPhone).trim().replace(/[\s\-\(\)\.\+]/g, '');
    if (cleanPhone.length === 12 && cleanPhone.startsWith('91')) {
      cleanPhone = cleanPhone.slice(2);
    } else if (cleanPhone.length === 11 && cleanPhone.startsWith('0')) {
      cleanPhone = cleanPhone.slice(1);
    }

    if (!cleanPhone || cleanPhone.length < 8) {
      return res.status(400).json({ success: false, ignored: true, reason: 'Valid phone number is required' });
    }

    const leadName = String(rawName || '').trim() || `WhatsApp ${cleanPhone.slice(-4)}`;
    const cleanMsg = String(messageText || 'WhatsApp Inquiry').trim();
    const leadSource = String(body.source || 'WhatsApp (Wababa)').trim();

    // Check if lead with this phone already exists
    const phoneSuffix = cleanPhone.slice(-10);
    const existing = await Registration.findOne({ phone: { $regex: `${phoneSuffix}$` } });

    if (existing) {
      existing.followUpHistory.push({
        outcome: existing.latestOutcome || 'Pending',
        callerName: 'Wababa WhatsApp Sync',
        nextFollowUpDate: existing.latestNextFollowUpDate || '',
        note: `💬 WhatsApp Msg: ${cleanMsg}`,
        createdAt: new Date()
      });
      await existing.save();
      return res.json({
        success: true,
        action: 'updated',
        leadType: existing.leadType || 'whatsapp',
        id: existing._id.toString()
      });
    }

    const activeWs = await Workshop.findOne({ isCompleted: { $ne: true } }).sort({ createdAt: -1 }).lean();

    const newLead = new Registration({
      name: leadName,
      phone: cleanPhone,
      email: String(extraEmail || '').trim(),
      city: String(extraCity || '').trim(),
      profession: String(extraProfession || 'WhatsApp Prospect').trim(),
      whyJoin: cleanMsg,
      interestArea: 'WhatsApp Inquiry',
      source: leadSource,
      tag: String(extraTag || '').trim(),
      workshopId: activeWs ? activeWs._id.toString() : '',
      workshopDate: activeWs ? activeWs.date : '',
      leadType: 'whatsapp',
      latestOutcome: 'Pending',
      latestCallerName: 'Wababa WhatsApp Sync',
      followUpHistory: [{
        outcome: 'Pending',
        callerName: 'Wababa WhatsApp Sync',
        nextFollowUpDate: '',
        note: `💬 Auto-captured from ${leadSource}: ${cleanMsg}`,
        createdAt: new Date()
      }],
      createdAt: new Date()
    });

    await newLead.save();
    console.log('💬 New WhatsApp Lead auto-added to WhatsApp Leads:', newLead.name, newLead.phone);

    return res.status(201).json({
      success: true,
      action: 'created',
      leadType: 'whatsapp',
      data: { ...newLead.toObject(), id: newLead._id.toString() }
    });
  } catch (error) {
    console.error('Error in WhatsApp webhook:', error);
    return res.status(500).json({ success: false, error: 'Webhook error' });
  }
};

app.post(['/api/webhooks/whatsapp', '/api/leads/whatsapp'], handleIncomingWhatsAppLead);

// Serve static client assets if built
const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(path.join(clientDistPath, 'index.html'));
    }
  });
}

app.listen(PORT, () => {
  console.log(`🚀 Banaviae Brand API Server running on http://localhost:${PORT}`);
});
