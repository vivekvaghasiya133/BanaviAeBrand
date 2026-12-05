import { useState, useEffect } from 'react';
import { API_URL } from '../config';

let cachedWorkshops = null;
let inflightPromise = null;

export function fetchActiveWorkshops(force = false) {
  if (cachedWorkshops && !force) {
    return Promise.resolve(cachedWorkshops);
  }
  if (!inflightPromise || force) {
    inflightPromise = fetch(`${API_URL}/api/workshops?_t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data && data.success) {
          cachedWorkshops = data.data || [];
          return cachedWorkshops;
        }
        return [];
      })
      .catch((err) => {
        console.error('Error fetching workshops:', err);
        return [];
      })
      .finally(() => {
        inflightPromise = null;
      });
  }
  return inflightPromise;
}

export function useWorkshops() {
  const [workshops, setWorkshops] = useState(cachedWorkshops || []);
  const [loading, setLoading] = useState(!cachedWorkshops);

  useEffect(() => {
    let mounted = true;
    fetchActiveWorkshops().then((data) => {
      if (mounted) {
        setWorkshops(data);
        setLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const primaryWorkshop = workshops[0] || null;
  return { workshops, loading, primaryWorkshop };
}
