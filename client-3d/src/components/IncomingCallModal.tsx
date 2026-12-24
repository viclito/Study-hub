import { PhoneCall, PhoneOff } from 'lucide-react';
import { FriendCallRingEvent } from '../net/socialNet';

interface IncomingCallModalProps {
  call: FriendCallRingEvent;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCallModal({ call, onAccept, onDecline }: IncomingCallModalProps) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(20, 23, 21, 0.58)',
        backdropFilter: 'blur(7px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 120,
        padding: 18,
      }}
    >
      <div
        style={{
          width: 'min(360px, 100%)',
          background:
            'radial-gradient(115% 65% at 50% 0%, #fff0bc 0%, rgba(255,240,188,0) 65%), linear-gradient(180deg, #f8f5ec 0%, #eef0ea 100%)',
          border: '2px solid #F5AA08',
          borderRadius: 28,
          padding: '28px 22px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
          textAlign: 'center',
          boxShadow: '0 24px 60px rgba(0,0,0,0.34)',
        }}
      >
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: '50%',
            background: 'linear-gradient(180deg, #FFC424 0%, #F5AA08 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 0 12px rgba(245, 170, 8, 0.22)',
          }}
        >
          <PhoneCall size={30} color="#1E211F" />
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#9C6D00', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            Incoming Study Call
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#1E211F', marginTop: 4 }}>
            {call.callerName}
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#575B54', marginTop: 4 }}>
            {call.lobbyName
              ? `Come join me in ${call.lobbyName}!`
              : call.message}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%', marginTop: 8 }}>
          <button
            onClick={onDecline}
            style={{
              border: 'none',
              borderRadius: 999,
              height: 48,
              background: 'rgba(196, 78, 72, 0.14)',
              color: '#C44E48',
              fontSize: 14,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              cursor: 'pointer',
            }}
          >
            <PhoneOff size={17} /> Decline
          </button>
          <button
            onClick={onAccept}
            style={{
              border: 'none',
              borderRadius: 999,
              height: 48,
              background: 'linear-gradient(180deg, #5DB36B 0%, #448F51 100%)',
              color: '#fff',
              fontSize: 14,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              cursor: 'pointer',
              boxShadow: '0 8px 18px rgba(68, 143, 81, 0.3)',
            }}
          >
            <PhoneCall size={17} /> Answer & Join
          </button>
        </div>
      </div>
    </div>
  );
}

interface OutgoingCallCardProps {
  friendName: string;
  onCancel: () => void;
}

export function OutgoingCallCard({ friendName, onCancel }: OutgoingCallCardProps) {
  return (
    <div
      style={{
        position: 'fixed',
        top: 'calc(58px + env(safe-area-inset-top, 0px))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 110,
        width: 'min(340px, 92vw)',
        background: '#fff',
        border: '2px solid #F5AA08',
        borderRadius: 999,
        padding: '10px 14px 10px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        boxShadow: '0 12px 30px rgba(30,33,31,0.2)',
      }}
    >
      <PhoneCall size={17} color="#D49A14" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: '#1E211F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Calling {friendName}...
        </div>
        <div style={{ fontSize: 10.5, fontWeight: 600, color: '#73766E' }}>
          Ringing inside bervic
        </div>
      </div>
      <button
        onClick={onCancel}
        style={{
          border: 'none',
          borderRadius: 999,
          padding: '6px 12px',
          background: 'rgba(196,78,72,0.14)',
          color: '#C44E48',
          fontSize: 11.5,
          fontWeight: 800,
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        Cancel
      </button>
    </div>
  );
}
