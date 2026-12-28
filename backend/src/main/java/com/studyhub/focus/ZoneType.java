package com.studyhub.focus;

public enum ZoneType {
    LOBBY(false, false, false),
    EXAM_HALL(true, false, false),
    STUDY_CENTER(true, false, false),
    CO_STUDY(true, false, true),
    DOUBT_CENTER(true, false, true),
    MEETING_ROOM(true, false, true),
    LOUNGE(false, true, true),
    REST_ROOM(false, false, false),
    LECTURER_ROOM(false, false, true);

    private final boolean focusZone;
    private final boolean breakZone;
    private final boolean voiceAllowed;

    ZoneType(boolean focusZone, boolean breakZone, boolean voiceAllowed) {
        this.focusZone = focusZone;
        this.breakZone = breakZone;
        this.voiceAllowed = voiceAllowed;
    }

    public boolean isFocusZone() {
        return focusZone;
    }

    public boolean isBreakZone() {
        return breakZone;
    }

    public boolean isVoiceAllowed() {
        return voiceAllowed;
    }
}
