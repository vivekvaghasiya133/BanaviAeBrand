import React, { useEffect, useRef, useState } from 'react';

export default function CustomCursor() {
  const outerRef = useRef(null);
  const dotRef = useRef(null);
  const posRef = useRef({ x: -100, y: -100 });
  const rafRef = useRef(null);
  const hoverRef = useRef({ isHovering: false, label: '' });

  const [hoverState, setHoverState] = useState({ isHovering: false, label: '' });

  useEffect(() => {
    // Skip custom cursor on touch devices or admin portal for maximum responsiveness
    if (window.matchMedia('(pointer: coarse)').matches || window.location.pathname === '/admin') {
      return;
    }

    const updateDOM = () => {
      rafRef.current = null;
      const { x, y } = posRef.current;
      const scale = hoverRef.current.isHovering ? 1.5 : 1;
      if (outerRef.current) {
        outerRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale})`;
      }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      }
    };

    const handleMouseMove = (e) => {
      posRef.current.x = e.clientX;
      posRef.current.y = e.clientY;
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(updateDOM);
      }

      const target = e.target?.closest?.('[data-cursor-label], a, button, [role="button"]');
      let nextHover = false;
      let nextLabel = '';
      if (target) {
        nextHover = true;
        const customLabel = target.getAttribute('data-cursor-label');
        if (customLabel) {
          nextLabel = customLabel;
        } else if (target.tagName.toLowerCase() === 'a') {
          nextLabel = 'Visit';
        } else if (target.tagName.toLowerCase() === 'button') {
          nextLabel = 'Select';
        }
      }

      if (hoverRef.current.isHovering !== nextHover || hoverRef.current.label !== nextLabel) {
        hoverRef.current = { isHovering: nextHover, label: nextLabel };
        setHoverState({ isHovering: nextHover, label: nextLabel });
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  if (typeof window !== 'undefined' && window.location.pathname === '/admin') {
    return null;
  }

  return (
    <>
      <div
        ref={outerRef}
        className="fixed top-0 left-0 pointer-events-none z-[9999] will-change-transform hidden md:flex items-center justify-center"
        style={{ transform: 'translate3d(-100px, -100px, 0) translate(-50%, -50%)' }}
      >
        <div
          className={`rounded-full transition-colors duration-200 flex items-center justify-center px-2 py-1 ${
            hoverState.label
              ? 'bg-[#3B82F6] text-[#0A0A0F] shadow-[0_0_20px_#3B82F6]'
              : hoverState.isHovering
              ? 'w-10 h-10 border border-[#3B82F6] bg-[#3B82F6]/10'
              : 'w-4 h-4 rounded-full border border-white/40'
          }`}
        >
          {hoverState.label && (
            <span className="text-[10px] font-black uppercase tracking-wider whitespace-nowrap">
              {hoverState.label}
            </span>
          )}
        </div>
      </div>

      <div
        ref={dotRef}
        className="fixed top-0 left-0 pointer-events-none z-[9999] w-1.5 h-1.5 bg-[#3B82F6] rounded-full will-change-transform hidden md:block"
        style={{
          transform: 'translate3d(-100px, -100px, 0) translate(-50%, -50%)',
          opacity: hoverState.label ? 0 : 1,
        }}
      />
    </>
  );
}
