
package com.attendify.backend.controller;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.attendify.backend.models.AttendanceSession;
import com.attendify.backend.models.Classroom;
import com.attendify.backend.repositories.AttendanceSessionRepository;
import com.attendify.backend.repositories.ClassroomRepository;

@RestController
@RequestMapping("/api/sessions")
@CrossOrigin(origins = "*")
public class AttendanceSessionController {

    private static final ZoneId MALAYSIA_ZONE =
            ZoneId.of("Asia/Kuala_Lumpur");

    private final AttendanceSessionRepository sessionRepository;
    private final ClassroomRepository classroomRepository;

    public AttendanceSessionController(
            AttendanceSessionRepository sessionRepository,
            ClassroomRepository classroomRepository) {

        this.sessionRepository = sessionRepository;
        this.classroomRepository = classroomRepository;
    }

    // Lecturer starts a session using a registered classroom
    @PostMapping("/start")
    public ResponseEntity<?> startSession(@RequestBody Map<String, Object> data) {

        String lecturerId = String.valueOf(data.get("lecturerId"));

        if (lecturerId.equals("null") || lecturerId.trim().isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Lecturer ID is required."));
        }

        if (data.get("classroomId") == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Please select a classroom."));
        }

        Long classroomId;

        try {
            classroomId = Long.valueOf(data.get("classroomId").toString());
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Invalid classroom ID."));
        }

        Optional<Classroom> classroomResult =
                classroomRepository.findById(classroomId);

        if (classroomResult.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Classroom not found."));
        }

        Optional<AttendanceSession> existingSession =
                sessionRepository.findFirstByLecturerIdAndStatusOrderByIdDesc(
                        lecturerId, "ACTIVE");

        if (existingSession.isPresent()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "You already have an active session."));
        }

        Classroom classroom = classroomResult.get();

        // Use the registered classroom GPS coordinates
        AttendanceSession session = new AttendanceSession(
                lecturerId,
                classroom.getLatitude(),
                classroom.getLongitude()
        );

        // Link the session to its classroom
        session.setClassroom(classroom);

        // Use the classroom's registered attendance radius
        session.setAllowedRadius(classroom.getAllowedRadius());

        sessionRepository.save(session);

        return ResponseEntity.ok(session);
    }

    // Pause session
    @PostMapping("/{id}/pause")
    public ResponseEntity<?> pauseSession(@PathVariable Long id) {

        Optional<AttendanceSession> result = sessionRepository.findById(id);

        if (result.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        AttendanceSession session = result.get();
        session.setStatus("PAUSED");
        sessionRepository.save(session);

        return ResponseEntity.ok(Map.of("message", "Session paused."));
    }

    // Resume session
    @PostMapping("/{id}/resume")
    public ResponseEntity<?> resumeSession(@PathVariable Long id) {

        Optional<AttendanceSession> result = sessionRepository.findById(id);

        if (result.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        AttendanceSession session = result.get();
        session.setStatus("ACTIVE");
        sessionRepository.save(session);

        return ResponseEntity.ok(Map.of("message", "Session resumed."));
    }

    // End session using Malaysia local time
    @PostMapping("/{id}/end")
    public ResponseEntity<?> endSession(@PathVariable Long id) {

        Optional<AttendanceSession> result = sessionRepository.findById(id);

        if (result.isEmpty()) {
            return ResponseEntity.notFound().build();
        }

        AttendanceSession session = result.get();
        session.setStatus("ENDED");
        session.setEndTime(LocalDateTime.now(MALAYSIA_ZONE));
        sessionRepository.save(session);

        return ResponseEntity.ok(Map.of("message", "Session ended."));
    }

    // Get lecturer's active session
    @GetMapping("/active/{lecturerId}")
    public ResponseEntity<?> getActiveSession(@PathVariable String lecturerId) {

        Optional<AttendanceSession> session =
                sessionRepository.findFirstByLecturerIdAndStatusOrderByIdDesc(
                        lecturerId, "ACTIVE");

        if (session.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "No active session found."));
        }

        return ResponseEntity.ok(session.get());
    }
}
