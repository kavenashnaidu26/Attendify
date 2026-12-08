
package com.attendify.backend.controller;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.attendify.backend.models.AttendanceRecord;
import com.attendify.backend.models.AttendanceSession;
import com.attendify.backend.models.Classroom;
import com.attendify.backend.models.User;
import com.attendify.backend.repositories.AttendanceRecordRepository;
import com.attendify.backend.repositories.AttendanceSessionRepository;
import com.attendify.backend.repositories.UserRepository;
import com.attendify.backend.service.GeofenceService;

@RestController
@RequestMapping("/api/attendance")
public class AttendanceController {

    private final GeofenceService geofenceService;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final UserRepository userRepository;
    private final AttendanceSessionRepository sessionRepository;

    public AttendanceController(
            GeofenceService geofenceService,
            AttendanceRecordRepository attendanceRecordRepository,
            UserRepository userRepository,
            AttendanceSessionRepository sessionRepository) {

        this.geofenceService = geofenceService;
        this.attendanceRecordRepository = attendanceRecordRepository;
        this.userRepository = userRepository;
        this.sessionRepository = sessionRepository;
    }

    private Map<String, Object> createResponse(
            boolean success, String message) {

        Map<String, Object> response = new HashMap<>();
        response.put("success", success);
        response.put("message", message);
        return response;
    }

    private Optional<AttendanceSession> getActiveSession() {
        return sessionRepository
                .findFirstByStatusOrderByIdDesc("ACTIVE");
    }

    private double calculateStudentDistance(
            double studentLat,
            double studentLon,
            AttendanceSession session) {

        return geofenceService.calculateDistanceMeters(
                studentLat,
                studentLon,
                session.getLatitude(),
                session.getLongitude());
    }

    private boolean isInsideGeofence(
            AttendanceSession session,
            double distance) {

        return distance <= session.getAllowedRadius();
    }

    private Classroom getSessionClassroom(AttendanceSession session) {
        return session.getClassroom();
    }

    /**
     * STEP 1: Verify student's GPS location.
     */
    @PostMapping("/verify-location")
    public ResponseEntity<Map<String, Object>> verifyLocation(
            @RequestBody Map<String, Object> payload) {

        Map<String, Object> response = new HashMap<>();

        String studentId = String.valueOf(
                payload.getOrDefault("studentId", ""));

        Number latNum = (Number) payload.get("latitude");
        Number lonNum = (Number) payload.get("longitude");

        if (studentId.isBlank() || latNum == null || lonNum == null) {
            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "Missing student ID or GPS location."));
        }

        double studentLat = latNum.doubleValue();
        double studentLon = lonNum.doubleValue();

        Optional<AttendanceSession> sessionOpt = getActiveSession();

        if (sessionOpt.isEmpty()) {
            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "No active attendance session."));
        }

        AttendanceSession session = sessionOpt.get();
        Classroom classroom = getSessionClassroom(session);

        if (classroom == null) {
            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "The active session has no registered classroom."));
        }

        double distance = calculateStudentDistance(
                studentLat, studentLon, session);

        double roundedDistance = Math.round(distance * 10.0) / 10.0;

        response.put("roomCode", classroom.getRoomCode());
        response.put("sessionId", session.getId());
        response.put("distanceMeters", roundedDistance);
        response.put("allowedRadius", session.getAllowedRadius());

        if (!isInsideGeofence(session, distance)) {

            response.put("success", false);
            response.put("biometricUnlocked", false);
            response.put("message",
                    String.format(
                            "Attendance rejected. You are %.1fm away. Maximum allowed distance is %.0fm.",
                            roundedDistance,
                            session.getAllowedRadius()));

            return ResponseEntity.badRequest().body(response);
        }

        Optional<User> userOpt =
                userRepository.findByStudentId(studentId);

        String registeredFingerprint = userOpt
                .map(User::getFingerprintId)
                .orElse(null);

        response.put("success", true);
        response.put("biometricUnlocked", true);
        response.put("fingerprintId", registeredFingerprint);
        response.put("message",
                String.format(
                        "Location verified at %s. You are %.1fm away. Select Face ID or Fingerprint.",
                        classroom.getRoomCode(),
                        roundedDistance));

        return ResponseEntity.ok(response);
    }

    /**
     * STEP 2: Verify biometric and save attendance.
     */
    @PostMapping({"/verify-biometric", "/verify-fingerprint"})
    public ResponseEntity<Map<String, Object>> verifyBiometric(
            @RequestBody Map<String, Object> payload) {

        Map<String, Object> response = new HashMap<>();

        String studentId = String.valueOf(
                payload.getOrDefault("studentId", ""));

        String biometricType = String.valueOf(
                payload.getOrDefault(
                        "biometricType", "FINGERPRINT"));

        String scannedFingerprintId =
                (String) payload.get("fingerprintId");

        Number latNum = (Number) payload.get("latitude");
        Number lonNum = (Number) payload.get("longitude");

        if (studentId.isBlank() || latNum == null || lonNum == null) {
            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "Missing student or GPS location data."));
        }

        double studentLat = latNum.doubleValue();
        double studentLon = lonNum.doubleValue();

        Optional<AttendanceSession> sessionOpt = getActiveSession();

        if (sessionOpt.isEmpty()) {
            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "Attendance session is not active."));
        }

        AttendanceSession session = sessionOpt.get();
        Classroom classroom = getSessionClassroom(session);

        if (classroom == null) {
            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "The active session has no registered classroom."));
        }

        // Verify GPS location again.
        double distance = calculateStudentDistance(
                studentLat, studentLon, session);

        if (!isInsideGeofence(session, distance)) {
            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "Biometric rejected. Student is outside the attendance area."));
        }

        // Prevent duplicate attendance.
        if (attendanceRecordRepository.existsByStudentIdAndSessionId(
                studentId, session.getId())) {

            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "You have already recorded attendance for this session."));
        }

        String normalizedBio =
                ("FACE_ID".equalsIgnoreCase(biometricType)
                || "FACE".equalsIgnoreCase(biometricType))
                ? "FACE_ID"
                : "FINGERPRINT";

        String bioLabel = "FACE_ID".equals(normalizedBio)
                ? "Face ID"
                : "Fingerprint";

        Optional<User> userOpt =
                userRepository.findByStudentId(studentId);

        if (userOpt.isEmpty()) {
            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "Student account not found."));
        }

        User user = userOpt.get();

        if (!user.isFingerprintRegistered()
                || user.getFingerprintId() == null
                || user.getFingerprintId().isBlank()) {

            return ResponseEntity.badRequest().body(
                    createResponse(false,
                            "No biometric template registered for this student."));
        }

        String databaseFingerprintId = user.getFingerprintId();

        if ("FINGERPRINT".equals(normalizedBio)
                && (scannedFingerprintId == null
                || scannedFingerprintId.isBlank()
                || !databaseFingerprintId.equalsIgnoreCase(
                        scannedFingerprintId))) {

            response.put("success", false);
            response.put("message",
                    "Fingerprint mismatch. Please try again.");

            return ResponseEntity.status(401).body(response);
        }

        String biometricRecordId = "FINGERPRINT".equals(normalizedBio)
                ? databaseFingerprintId
                : "FACE-" + studentId + "-VERIFIED";

        double roundedDistance =
                Math.round(distance * 10.0) / 10.0;

        // Create attendance record using Malaysia local time.
        AttendanceRecord record = new AttendanceRecord(
                studentId,
                user.getName(),
                classroom.getRoomCode(),
                "PRESENT",
                normalizedBio,
                biometricRecordId,
                roundedDistance,
                studentLat,
                studentLon,
                LocalDateTime.now(ZoneId.of("Asia/Kuala_Lumpur")));

        record.setSessionId(session.getId());

        attendanceRecordRepository.save(record);

        response.put("success", true);
        response.put("sessionId", session.getId());
        response.put("roomCode", classroom.getRoomCode());
        response.put("biometricType", normalizedBio);
        response.put("fingerprintId", biometricRecordId);
        response.put("distanceMeters", roundedDistance);
        response.put("record", record);

        response.put("message",
                "Attendance successfully recorded for "
                        + classroom.getRoomCode()
                        + " using " + bioLabel + ".");

        return ResponseEntity.ok(response);
    }

    /**
     * STEP 3: Retrieve attendance records.
     */
    @GetMapping
    public List<AttendanceRecord> getAttendanceRecords(
            @RequestParam(required = false) String studentId) {

        if (studentId != null && !studentId.isBlank()) {
            return attendanceRecordRepository
                    .findByStudentIdOrderByTimestampDesc(studentId);
        }

        return attendanceRecordRepository
                .findAllByOrderByTimestampDesc();
    }
}
