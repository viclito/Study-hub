import { useEffect, useState } from 'react';
import {
  Bell,
  GraduationCap,
  Layers,
  Lock,
  Mic,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  VolumeX,
  X,
} from 'lucide-react';
import {
  HallSettings,
  MAX_ATMOSPHERES_PER_STAFF,
  RoomGroupSession,
  UserRole,
} from '../world/types';

interface LecturerControlModalProps {
  role: UserRole;
  onChangeRole: (role: UserRole) => void;
  halls: HallSettings[];
  activeHallId: string;
  onSelectHall: (id: string) => void;
  onCreateHall: (name: string, subjectTag: string, assignedStudents: number, maxCapacity: number) => void;
  onArchiveHall: (id: string) => void;
  onApplyPreset: (preset: '70_MIXED' | '480_SAME') => void;
  onUpdateHall: (id: string, patch: Partial<HallSettings>) => void;
  onCreateOfficialRoom: (kind: 'MEETING' | 'CO_STUDY', title: string, maxMembers: number) => void;
  sessions: RoomGroupSession[];
  onClose: () => void;
}

const SUBJECT_PRESETS = ['Banking', 'SSC', 'Railways', 'NEET', 'JEE'];

export function LecturerControlModal({
  role,
  onChangeRole,
  halls,
  activeHallId,
  onSelectHall,
  onCreateHall,
  onArchiveHall,
  onApplyPreset,
  onUpdateHall,
  onCreateOfficialRoom,
  sessions,
  onClose,
}: LecturerControlModalProps) {
  const isStaff = role === 'STAFF';
  const activeHall = halls.find((h) => h.id === activeHallId) ?? halls[0];
  const [newHallName, setNewHallName] = useState('');
  const [newHallSubject, setNewHallSubject] = useState('Railways');
  const [newHallStudents, setNewHallStudents] = useState(20);
  const [newHallCap, setNewHallCap] = useState(30);

  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<'MEETING' | 'CO_STUDY'>('MEETING');
  const [newMax, setNewMax] = useState(20);
  const [draftAnnouncement, setDraftAnnouncement] = useState(activeHall?.announcement ?? '');

  useEffect(() => {
    setDraftAnnouncement(activeHall?.announcement ?? '');
  }, [activeHall?.id, activeHall?.announcement]);

  const officialRooms = sessions.filter((s) => s.official);
  const totalStudents = halls.reduce((sum, h) => sum + h.assignedStudents, 0);
  const totalCapacity = halls.reduce((sum, h) => sum + h.maxCapacity, 0);
  const canAddMore = halls.length < MAX_ATMOSPHERES_PER_STAFF;

  // Number repeated classroom names cleanly (e.g. "Banking #1", "Banking #2")
  const nameCounts = halls.reduce<Record<string, number>>((acc, h) => {
    const key = h.name.trim().toLowerCase();
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const seenCounts: Record<string, number> = {};
  const labelFor = (h: HallSettings) => {
    const key = h.name.trim().toLowerCase();
    if ((nameCounts[key] ?? 0) <= 1) return h.name;
    seenCounts[key] = (seenCounts[key] ?? 0) + 1;
    return `${h.name} #${seenCounts[key]}`;
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(44, 48, 46, 0.36)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 55,
        padding: 16,
      }}
    >
      <div
        style={{
          width: 'min(800px, 100%)',
          maxHeight: 'min(690px, 94vh)',
          background: 'var(--paper)',
          border: '1.5px solid var(--border)',
          borderRadius: 18,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 13,
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              background: 'rgba(122,79,125,0.16)',
              color: '#7a4f7d',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <GraduationCap size={20} />
          </div>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>Lecturer & Staff Control Room</h2>
            <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              Manage up to <strong>3 active classroom atmospheres</strong> — distinct subjects (Banking, SSC, Railways) or 3 classes of the same subject.
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              marginLeft: 'auto',
              border: '1px solid var(--border)',
              background: 'var(--card-elevated)',
              borderRadius: 10,
              padding: 6,
              display: 'flex',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Role Preview Switcher */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            padding: '8px 12px',
            borderRadius: 12,
            background: 'var(--card)',
            border: '1px solid var(--border)',
          }}
        >
          <ShieldCheck size={16} color={isStaff ? '#7a4f7d' : 'var(--ink-muted)'} />
          <span style={{ fontSize: 12.5, fontWeight: 700 }}>Active Role:</span>
          <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
            {(['STUDENT', 'STAFF'] as UserRole[]).map((r) => (
              <button
                key={r}
                onClick={() => onChangeRole(r)}
                style={{
                  padding: '5px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  border: `1.5px solid ${role === r ? (r === 'STAFF' ? '#7a4f7d' : 'var(--slate)') : 'var(--border)'}`,
                  background: role === r ? (r === 'STAFF' ? '#7a4f7d' : 'var(--slate)') : 'var(--card-elevated)',
                  color: role === r ? '#fff' : 'var(--ink)',
                }}
              >
                {r === 'STAFF' ? 'STAFF (Lecturer)' : 'STUDENT'}
              </button>
            ))}
          </div>
        </div>

        {!isStaff && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              borderRadius: 11,
              background: 'rgba(217,130,69,0.12)',
              border: '1px solid rgba(217,130,69,0.35)',
              fontSize: 12.5,
              color: 'var(--ink)',
            }}
          >
            <Lock size={15} color="var(--terracotta)" />
            <span>
              Viewing as <strong>Student</strong> — you can switch between active classrooms below, while only <strong>Staff / Lecturers</strong> can create or edit atmospheres.
            </span>
          </div>
        )}

        {/* Active Classrooms / Atmospheres (Max 3 per staff) */}
        <div
          style={{
            background: 'var(--card-elevated)',
            border: '1.5px solid var(--border)',
            borderRadius: 13,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 700 }}>
              <Layers size={15} color="#7a4f7d" />
              Active Classrooms ({halls.length}/{MAX_ATMOSPHERES_PER_STAFF})
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 7,
                  background: 'rgba(122,79,125,0.12)',
                  color: '#7a4f7d',
                }}
              >
                {totalStudents}/{totalCapacity} students total
              </span>
            </div>
            {isStaff && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  onClick={() => onApplyPreset('70_MIXED')}
                  style={{
                    border: '1px solid var(--border)',
                    background: 'var(--card)',
                    borderRadius: 8,
                    padding: '4px 9px',
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--ink)',
                  }}
                >
                  70 Split (30/20/20)
                </button>
                <button
                  onClick={() => onApplyPreset('480_SAME')}
                  style={{
                    border: '1px solid var(--border)',
                    background: 'var(--card)',
                    borderRadius: 8,
                    padding: '4px 9px',
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#7a4f7d',
                  }}
                >
                  480 Banking (160×3)
                </button>
              </div>
            )}
          </div>

          {/* Classroom Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
            {halls.map((h) => {
              const selected = h.id === activeHall?.id;
              return (
                <div
                  key={h.id}
                  onClick={() => onSelectHall(h.id)}
                  style={{
                    cursor: 'pointer',
                    borderRadius: 11,
                    padding: '10px 12px',
                    border: `1.5px solid ${selected ? '#7a4f7d' : 'var(--border)'}`,
                    background: selected ? 'rgba(122,79,125,0.09)' : '#fff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>{labelFor(h)}</span>
                    {isStaff && halls.length > 1 && (
                      <button
                        title="Archive classroom"
                        onClick={(e) => {
                          e.stopPropagation();
                          onArchiveHall(h.id);
                        }}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--danger)',
                          display: 'flex',
                          padding: 2,
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 5,
                        background: 'rgba(59,110,140,0.12)',
                        color: 'var(--slate)',
                      }}
                    >
                      {h.subjectTag}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 600 }}>
                      {h.assignedStudents}/{h.maxCapacity} students
                    </span>
                    {h.examMode && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 800,
                          color: '#c44e48',
                        }}
                      >
                        SILENT
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Create New Classroom Atmosphere */}
          {isStaff && (
            <div
              style={{
                borderTop: '1px solid var(--border)',
                paddingTop: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-muted)' }}>
                  Quick subject:
                </span>
                {SUBJECT_PRESETS.map((sub) => (
                  <button
                    key={sub}
                    disabled={!canAddMore}
                    onClick={() => {
                      setNewHallSubject(sub);
                      setNewHallName(sub);
                    }}
                    style={{
                      border: `1px solid ${newHallSubject === sub ? '#7a4f7d' : 'var(--border)'}`,
                      background: newHallSubject === sub ? 'rgba(122,79,125,0.14)' : '#fff',
                      color: 'var(--ink)',
                      borderRadius: 6,
                      padding: '2px 8px',
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    {sub}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  disabled={!canAddMore}
                  value={newHallName}
                  onChange={(e) => setNewHallName(e.target.value)}
                  placeholder="Classroom name (duplicates allowed)"
                  style={{
                    flex: 1,
                    minWidth: 170,
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                    padding: '6px 10px',
                    background: '#fff',
                    fontSize: 12.5,
                  }}
                />
                <input
                  disabled={!canAddMore}
                  value={newHallSubject}
                  onChange={(e) => setNewHallSubject(e.target.value)}
                  placeholder="Subject"
                  style={{
                    width: 105,
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                    padding: '6px 9px',
                    background: '#fff',
                    fontSize: 12.5,
                  }}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'var(--ink-muted)' }}>
                  Stu
                  <input
                    type="number"
                    min={0}
                    max={500}
                    disabled={!canAddMore}
                    value={newHallStudents}
                    onChange={(e) => setNewHallStudents(Math.max(0, Math.min(500, Number(e.target.value) || 0)))}
                    style={{ width: 58, textAlign: 'center', border: '1px solid var(--border)', borderRadius: 8, padding: '5px 4px', fontSize: 12, fontWeight: 700 }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: 'var(--ink-muted)' }}>
                  Cap
                  <input
                    type="number"
                    min={5}
                    max={500}
                    disabled={!canAddMore}
                    value={newHallCap}
                    onChange={(e) => setNewHallCap(Math.max(5, Math.min(500, Number(e.target.value) || 30)))}
                    style={{ width: 58, textAlign: 'center', border: '1px solid var(--border)', borderRadius: 8, padding: '5px 4px', fontSize: 12, fontWeight: 700 }}
                  />
                </label>
                <button
                  disabled={!canAddMore}
                  onClick={() => {
                    const name = newHallName.trim() || newHallSubject.trim() || 'Study Hall';
                    const subject = newHallSubject.trim() || name;
                    const cap = Math.max(5, Math.min(500, Math.max(newHallCap, newHallStudents)));
                    onCreateHall(name, subject, Math.min(newHallStudents, cap), cap);
                    setNewHallName('');
                  }}
                  style={{
                    border: 'none',
                    borderRadius: 9,
                    padding: '7px 12px',
                    fontWeight: 700,
                    fontSize: 12,
                    background: canAddMore ? '#7a4f7d' : 'var(--border)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Plus size={14} /> Add Class
                </button>
              </div>
              {!canAddMore && (
                <div style={{ fontSize: 11, color: 'var(--terracotta)', fontWeight: 700 }}>
                  Maximum of 3 active atmospheres reached. Archive one above to add another classroom.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Selected Atmosphere Settings */}
        {activeHall && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 12,
              opacity: isStaff ? 1 : 0.72,
            }}
          >
            <div style={{ background: 'var(--card-elevated)', border: '1.5px solid var(--border)', borderRadius: 13, padding: 14 }}>
              <label style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-muted)', display: 'block', marginBottom: 4 }}>
                Selected Classroom Name
              </label>
              <input
                disabled={!isStaff}
                value={activeHall.name}
                onChange={(e) => onUpdateHall(activeHall.id, { name: e.target.value })}
                style={{
                  width: '100%',
                  border: '1px solid var(--border)',
                  borderRadius: 9,
                  padding: '6px 10px',
                  background: '#fff',
                  fontWeight: 600,
                }}
              />
              <label style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-muted)', display: 'block', marginTop: 8, marginBottom: 4 }}>
                Subject Tag
              </label>
              <input
                disabled={!isStaff}
                value={activeHall.subjectTag}
                onChange={(e) => onUpdateHall(activeHall.id, { subjectTag: e.target.value })}
                style={{
                  width: '100%',
                  border: '1px solid var(--border)',
                  borderRadius: 9,
                  padding: '6px 10px',
                  background: '#fff',
                  fontWeight: 600,
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Assigned / Cap</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    disabled={!isStaff}
                    value={activeHall.assignedStudents}
                    onChange={(e) => {
                      const next = Math.max(0, Math.min(500, Number(e.target.value) || 0));
                      onUpdateHall(activeHall.id, {
                        assignedStudents: next,
                        maxCapacity: Math.max(activeHall.maxCapacity, next),
                      });
                    }}
                    style={{ width: 60, textAlign: 'center', border: '1px solid var(--border)', borderRadius: 8, padding: '4px 5px', fontWeight: 700 }}
                  />
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>/</span>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    disabled={!isStaff}
                    value={activeHall.maxCapacity}
                    onChange={(e) => {
                      const cap = Math.max(5, Math.min(500, Number(e.target.value) || 50));
                      onUpdateHall(activeHall.id, {
                        maxCapacity: cap,
                        assignedStudents: Math.min(activeHall.assignedStudents, cap),
                      });
                    }}
                    style={{ width: 60, textAlign: 'center', border: '1px solid var(--border)', borderRadius: 8, padding: '4px 5px', fontWeight: 700 }}
                  />
                </div>
              </div>
            </div>

            <div style={{ background: 'var(--card-elevated)', border: '1.5px solid var(--border)', borderRadius: 13, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <ToggleRow
                icon={<VolumeX size={15} />}
                label="Strict Exam Silence Mode"
                active={activeHall.examMode}
                disabled={!isStaff}
                accent="#c44e48"
                onToggle={() => onUpdateHall(activeHall.id, { examMode: !activeHall.examMode })}
              />
              <ToggleRow
                icon={<Users size={15} />}
                label="Allow Student Peer Groups"
                active={activeHall.allowStudentGroups}
                disabled={!isStaff}
                accent="var(--sage)"
                onToggle={() => onUpdateHall(activeHall.id, { allowStudentGroups: !activeHall.allowStudentGroups })}
              />
              <ToggleRow
                icon={<Mic size={15} />}
                label="Enable Campus Voice Rooms"
                active={activeHall.voiceEnabled}
                disabled={!isStaff}
                accent="var(--slate)"
                onToggle={() => onUpdateHall(activeHall.id, { voiceEnabled: !activeHall.voiceEnabled })}
              />
            </div>
          </div>
        )}

        {/* Live Hall Announcement Banner */}
        {activeHall && (
          <div style={{ background: 'var(--card-elevated)', border: '1.5px solid var(--border)', borderRadius: 13, padding: 14 }}>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <Bell size={14} color="#7a4f7d" /> Announcement for {activeHall.name}
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                disabled={!isStaff}
                value={draftAnnouncement}
                onChange={(e) => setDraftAnnouncement(e.target.value)}
                placeholder="e.g. Banking mock test starts at 3:00 PM — keep mics muted."
                style={{
                  flex: 1,
                  border: '1px solid var(--border)',
                  borderRadius: 9,
                  padding: '7px 10px',
                  background: '#fff',
                }}
              />
              <button
                disabled={!isStaff}
                onClick={() => onUpdateHall(activeHall.id, { announcement: draftAnnouncement.trim() })}
                style={{
                  border: 'none',
                  borderRadius: 9,
                  padding: '7px 14px',
                  fontWeight: 700,
                  fontSize: 12.5,
                  background: isStaff ? '#7a4f7d' : 'var(--border)',
                  color: '#fff',
                }}
              >
                Broadcast
              </button>
            </div>
          </div>
        )}

        {/* Staff Create Official Session */}
        <div style={{ background: 'var(--card-elevated)', border: '1.5px solid var(--border)', borderRadius: 13, padding: 14 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>
            Create Official Staff Session
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              disabled={!isStaff}
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as 'MEETING' | 'CO_STUDY')}
              style={{ border: '1px solid var(--border)', borderRadius: 9, padding: '7px 10px', background: '#fff' }}
            >
              <option value="MEETING">Official Lecture / Meeting</option>
              <option value="CO_STUDY">Official Guided Co-Study</option>
            </select>
            <input
              disabled={!isStaff}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Quantitative Aptitude Revision"
              style={{ flex: 1, minWidth: 180, border: '1px solid var(--border)', borderRadius: 9, padding: '7px 10px', background: '#fff' }}
            />
            <input
              type="number"
              min={2}
              max={50}
              disabled={!isStaff}
              value={newMax}
              onChange={(e) => setNewMax(Math.max(2, Math.min(50, Number(e.target.value) || 20)))}
              style={{ width: 64, textAlign: 'center', border: '1px solid var(--border)', borderRadius: 9, padding: '7px 6px' }}
            />
            <button
              disabled={!isStaff || !newTitle.trim()}
              onClick={() => {
                onCreateOfficialRoom(newKind, newTitle.trim(), newMax);
                setNewTitle('');
              }}
              style={{
                border: 'none',
                borderRadius: 9,
                padding: '7px 14px',
                fontWeight: 700,
                fontSize: 12.5,
                background: isStaff && newTitle.trim() ? 'var(--sage)' : 'var(--border)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Plus size={15} /> Create
            </button>
          </div>
          {officialRooms.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              {officialRooms.map((r) => (
                <span
                  key={r.id}
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    padding: '4px 9px',
                    borderRadius: 8,
                    background: 'rgba(122,79,125,0.12)',
                    color: '#7a4f7d',
                  }}
                >
                  STAFF · {r.title} ({r.approvedMembers.length}/{r.maxMembers})
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  icon,
  label,
  active,
  disabled,
  accent,
  onToggle,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  disabled: boolean;
  accent: string;
  onToggle: () => void;
}) {
  return (
    <button
      disabled={disabled}
      onClick={onToggle}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        border: '1px solid var(--border)',
        background: active ? `${accent}14` : '#fff',
        borderRadius: 9,
        padding: '6px 10px',
        fontSize: 12,
        fontWeight: 700,
        color: 'var(--ink)',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {icon} {label}
      </span>
      <span
        style={{
          fontSize: 10.5,
          padding: '2px 7px',
          borderRadius: 6,
          background: active ? accent : 'var(--border)',
          color: '#fff',
        }}
      >
        {active ? 'ON' : 'OFF'}
      </span>
    </button>
  );
}
