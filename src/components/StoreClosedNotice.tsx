'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useStoreHours } from '@/hooks/useStoreHours';

export default function StoreClosedNotice() {
  const { isClosed, message } = useStoreHours();
  const [dismissed, setDismissed] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isClosed) return null;

  return (
    <>
      <p className="store-closed-notice">
        {message}
      </p>

      {mounted && !dismissed && createPortal(
        <div
          onClick={() => setDismissed(true)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(40, 20, 28, 0.5)',
            backdropFilter: 'blur(4px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              background: 'linear-gradient(160deg, #fffdfe 0%, #fceef2 100%)',
              borderRadius: '22px',
              width: '100%',
              maxWidth: '320px',
              aspectRatio: '1 / 1',
              padding: '36px 32px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              boxShadow: '0 24px 60px rgba(80, 50, 57, 0.22)',
              overflow: 'hidden',
            }}
          >
            {/* Inner greeting-card frame */}
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: '12px',
                borderRadius: '14px',
                border: '1px solid rgba(219, 138, 158, 0.4)',
                pointerEvents: 'none',
              }}
            />

            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="ปิดหน้าต่าง"
              style={{
                position: 'absolute',
                top: '20px',
                right: '20px',
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                border: '1px solid rgba(219, 138, 158, 0.35)',
                background: 'rgba(255, 255, 255, 0.85)',
                color: '#8f5a6a',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2,
              }}
            >
              ✕
            </button>

            <span
              style={{
                fontFamily: "'Cormorant Garamond', 'Italiana', serif",
                fontStyle: 'italic',
                fontSize: '1.05rem',
                letterSpacing: '0.06em',
                color: '#db8a9e',
                marginBottom: '12px',
              }}
            >
              &ldquo;Bear has flower&rdquo;
            </span>

            <div
              aria-hidden="true"
              style={{
                width: '44px',
                height: '1px',
                background: 'linear-gradient(to right, transparent, #db8a9e, transparent)',
                marginBottom: '20px',
              }}
            />

            <p
              style={{
                margin: 0,
                fontSize: '1.25rem',
                fontWeight: 600,
                lineHeight: 1.6,
                color: '#503239',
                wordBreak: 'break-word',
              }}
            >
              {message}
            </p>

            <div
              aria-hidden="true"
              style={{
                width: '44px',
                height: '1px',
                background: 'linear-gradient(to right, transparent, #db8a9e, transparent)',
                marginTop: '20px',
              }}
            />
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

