
package com.attendify.backend.controller;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.attendify.backend.models.Classroom;
import com.attendify.backend.repositories.ClassroomRepository;

@RestController
@RequestMapping("/api/classrooms")
public class ClassroomController {

    private final ClassroomRepository classroomRepository;

    public ClassroomController(ClassroomRepository classroomRepository) {
        this.classroomRepository = classroomRepository;
    }

    // GET: Retrieve all classrooms
    @GetMapping
    public List<Classroom> getAllClassrooms() {
        return classroomRepository.findAll();
    }

    // POST: Add a new classroom
    @PostMapping
    public ResponseEntity<Map<String, Object>> createClassroom(
            @RequestBody Classroom classroom) {

        Map<String, Object> response = new HashMap<>();

        if (classroom.getRoomCode() == null
                || classroom.getRoomCode().isBlank()) {
            response.put("success", false);
            response.put("message", "Room code is required.");
            return ResponseEntity.badRequest().body(response);
        }

        String roomCode = classroom.getRoomCode().trim().toUpperCase();

        // Check for duplicate classroom
        if (classroomRepository.findByRoomCode(roomCode).isPresent()) {
            response.put("success", false);
            response.put("message", "This classroom already exists.");
            return ResponseEntity.badRequest().body(response);
        }

        if (classroom.getLatitude() < -90
                || classroom.getLatitude() > 90
                || classroom.getLongitude() < -180
                || classroom.getLongitude() > 180) {
            response.put("success", false);
            response.put("message", "Invalid GPS coordinates.");
            return ResponseEntity.badRequest().body(response);
        }

        classroom.setRoomCode(roomCode);

        // Default geofence radius: 50 metres
        if (classroom.getAllowedRadius() <= 0) {
            classroom.setAllowedRadius(50.0);
        }

        Classroom saved = classroomRepository.save(classroom);

        response.put("success", true);
        response.put("classroom", saved);
        response.put("message", "Classroom added successfully.");

        return ResponseEntity.ok(response);
    }

    // PUT: Edit an existing classroom
    @PutMapping("/{id}")
    public ResponseEntity<Map<String, Object>> updateClassroom(
            @PathVariable Long id,
            @RequestBody Classroom updatedClassroom) {

        Map<String, Object> response = new HashMap<>();

        Optional<Classroom> existing = classroomRepository.findById(id);

        if (existing.isEmpty()) {
            response.put("success", false);
            response.put("message", "Classroom not found.");
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(response);
        }

        if (updatedClassroom.getRoomCode() == null
                || updatedClassroom.getRoomCode().isBlank()) {
            response.put("success", false);
            response.put("message", "Room code is required.");
            return ResponseEntity.badRequest().body(response);
        }

        String roomCode = updatedClassroom.getRoomCode().trim().toUpperCase();

        // Prevent duplicate room codes when editing
        Optional<Classroom> duplicate =
                classroomRepository.findByRoomCode(roomCode);

        if (duplicate.isPresent()
                && !duplicate.get().getId().equals(id)) {
            response.put("success", false);
            response.put("message",
                    "Another classroom already uses this room code.");
            return ResponseEntity.badRequest().body(response);
        }

        if (updatedClassroom.getLatitude() < -90
                || updatedClassroom.getLatitude() > 90
                || updatedClassroom.getLongitude() < -180
                || updatedClassroom.getLongitude() > 180) {
            response.put("success", false);
            response.put("message", "Invalid GPS coordinates.");
            return ResponseEntity.badRequest().body(response);
        }

        Classroom classroom = existing.get();

        classroom.setRoomCode(roomCode);
        classroom.setFloorLevel(updatedClassroom.getFloorLevel());
        classroom.setLatitude(updatedClassroom.getLatitude());
        classroom.setLongitude(updatedClassroom.getLongitude());

        if (updatedClassroom.getAllowedRadius() > 0) {
            classroom.setAllowedRadius(updatedClassroom.getAllowedRadius());
        } else {
            classroom.setAllowedRadius(50.0);
        }

        Classroom saved = classroomRepository.save(classroom);

        response.put("success", true);
        response.put("classroom", saved);
        response.put("message", "Classroom updated successfully.");

        return ResponseEntity.ok(response);
    }

    // DELETE: Remove a classroom
    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteClassroom(
            @PathVariable Long id) {

        Map<String, Object> response = new HashMap<>();

        if (!classroomRepository.existsById(id)) {
            response.put("success", false);
            response.put("message", "Classroom not found.");
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(response);
        }

        classroomRepository.deleteById(id);

        response.put("success", true);
        response.put("message", "Classroom deleted successfully.");

        return ResponseEntity.ok(response);
    }
}
