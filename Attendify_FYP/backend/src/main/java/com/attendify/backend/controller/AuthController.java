
package com.attendify.backend.controller;

import com.attendify.backend.models.User;
import com.attendify.backend.repositories.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final UserRepository userRepository;

    public AuthController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    // LOGIN
    @PostMapping("/auth/login")
    public ResponseEntity<Map<String, Object>> login(
            @RequestBody Map<String, String> credentials) {

        Map<String, Object> response = new HashMap<>();

        String studentId = credentials.get("studentId");
        String password = credentials.get("password");

        if (studentId == null || studentId.isBlank()
                || password == null || password.isBlank()) {
            response.put("success", false);
            response.put("message", "Missing ID or password.");
            return ResponseEntity.badRequest().body(response);
        }

        Optional<User> userOpt =
                userRepository.findByStudentId(studentId.trim());

        if (userOpt.isEmpty()
                || !userOpt.get().getPassword().equals(password)) {
            response.put("success", false);
            response.put("message", "Invalid ID or password.");
            return ResponseEntity.status(401).body(response);
        }

        User user = userOpt.get();

        /* Self-registered accounts wait for an administrator. The check runs
           after the password check so a wrong password never reveals it. */
        if (user.isPending()) {
            response.put("success", false);
            response.put("status", "PENDING");
            response.put("message",
                    "Your account is awaiting administrator approval.");
            return ResponseEntity.status(403).body(response);
        }

        response.put("success", true);
        response.put("studentId", user.getStudentId());
        response.put("name", user.getName());
        response.put("role", user.getRole());
        response.put("email", user.getEmail());
        response.put("status", user.getStatus());
        response.put("fingerprintId", user.getFingerprintId());
        response.put("fingerprintRegistered",
                user.isFingerprintRegistered());
        response.put("message",
                "Login successful for " + user.getName());

        return ResponseEntity.ok(response);
    }

    // SIGN UP (self-registration, starts as PENDING)
    @PostMapping("/auth/signup")
    public ResponseEntity<Map<String, Object>> signup(
            @RequestBody Map<String, String> payload) {

        Map<String, Object> response = new HashMap<>();

        String role = trimmed(payload.get("role")).toUpperCase();
        String name = trimmed(payload.get("name"));
        String email = trimmed(payload.get("email"));
        String studentId = trimmed(payload.get("studentId")).toUpperCase();
        String password = payload.get("password") == null ? "" : payload.get("password");

        if (!role.equals("STUDENT") && !role.equals("LECTURER")) {
            response.put("message", "Choose whether you are a student or a lecturer.");
            response.put("field", "role");
            return ResponseEntity.badRequest().body(response);
        }

        if (name.length() < 2) {
            response.put("message", "Enter your full name.");
            response.put("field", "name");
            return ResponseEntity.badRequest().body(response);
        }

        if (!email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
            response.put("message", "Enter a valid email address.");
            response.put("field", "email");
            return ResponseEntity.badRequest().body(response);
        }

        if (!studentId.matches("[A-Za-z0-9-]{3,20}")) {
            response.put("message", "Use 3-20 letters, digits or dashes.");
            response.put("field", "studentId");
            return ResponseEntity.badRequest().body(response);
        }

        if (password.length() < 8
                || !password.matches(".*[A-Za-z].*")
                || !password.matches(".*[0-9].*")) {
            response.put("message",
                    "Use at least 8 characters, with a letter and a number.");
            response.put("field", "password");
            return ResponseEntity.badRequest().body(response);
        }

        if (userRepository.findByStudentId(studentId).isPresent()) {
            response.put("message", "That ID is already registered.");
            response.put("field", "studentId");
            return ResponseEntity.badRequest().body(response);
        }

        for (User existing : userRepository.findAll()) {
            if (existing.getEmail() != null
                    && existing.getEmail().equalsIgnoreCase(email)) {
                response.put("message", "That email address is already registered.");
                response.put("field", "email");
                return ResponseEntity.badRequest().body(response);
            }
        }

        User user = new User();
        user.setStudentId(studentId);
        user.setName(name);
        user.setEmail(email);
        user.setPhone(trimmed(payload.get("phone")));
        user.setPassword(password);
        user.setRole(role);
        user.setStatus("PENDING");
        user.setFingerprintId(null);
        user.setFingerprintRegistered(false);

        if (role.equals("STUDENT")) {
            user.setProgramme(trimmed(payload.get("programme")));
            user.setIntake(trimmed(payload.get("intake")));

            String year = trimmed(payload.get("yearOfStudy"));
            if (!year.isEmpty()) {
                try {
                    user.setYearOfStudy(Integer.valueOf(year));
                } catch (NumberFormatException ignored) {
                    // a free-text year is not worth rejecting the sign-up for
                }
            }
        } else {
            user.setDepartment(trimmed(payload.get("department")));
            user.setOffice(trimmed(payload.get("office")));
        }

        userRepository.save(user);

        response.put("success", true);
        response.put("studentId", user.getStudentId());
        response.put("status", "PENDING");
        response.put("message", "Account created. An administrator must approve it before you can sign in.");

        return ResponseEntity.status(201).body(response);
    }

    // APPROVE A PENDING ACCOUNT
    @PostMapping("/users/{studentId}/approve")
    public ResponseEntity<Map<String, Object>> approveUser(
            @PathVariable String studentId) {

        Map<String, Object> response = new HashMap<>();

        Optional<User> userOpt =
                userRepository.findByStudentId(trimmed(studentId).toUpperCase());

        if (userOpt.isEmpty()) {
            response.put("success", false);
            response.put("message", "User not found.");
            return ResponseEntity.status(404).body(response);
        }

        User user = userOpt.get();
        user.setStatus("ACTIVE");
        userRepository.save(user);

        response.put("success", true);
        response.put("studentId", user.getStudentId());
        response.put("status", "ACTIVE");
        response.put("message", user.getName() + " can now sign in.");

        return ResponseEntity.ok(response);
    }

    private static String trimmed(String value) {
        return value == null ? "" : value.trim();
    }

    // VIEW ALL USERS
    @GetMapping("/users")
    public List<Map<String, Object>> getAllUsers() {

        return userRepository.findAll().stream().map(user -> {
            Map<String, Object> data = new HashMap<>();

            data.put("id", user.getId());
            data.put("studentId", user.getStudentId());
            data.put("name", user.getName());
            data.put("email", user.getEmail());
            data.put("role", user.getRole());
            data.put("status", user.getStatus());
            data.put("programme", user.getProgramme());
            data.put("yearOfStudy", user.getYearOfStudy());
            data.put("intake", user.getIntake());
            data.put("department", user.getDepartment());
            data.put("office", user.getOffice());
            data.put("fingerprintRegistered",
                    user.isFingerprintRegistered());

            return data;
        }).toList();
    }

    // ADD USER
    @PostMapping("/users")
    public ResponseEntity<Map<String, Object>> createUser(
            @RequestBody User newUser) {

        Map<String, Object> response = new HashMap<>();

        if (newUser.getStudentId() == null
                || newUser.getStudentId().isBlank()
                || newUser.getName() == null
                || newUser.getName().isBlank()) {

            response.put("success", false);
            response.put("message", "User ID and Name are required.");

            return ResponseEntity.badRequest().body(response);
        }

        String cleanId =
                newUser.getStudentId().trim().toUpperCase();

        if (userRepository.findByStudentId(cleanId).isPresent()) {
            response.put("success", false);
            response.put("message", "User ID already exists.");
            return ResponseEntity.badRequest().body(response);
        }

        newUser.setStudentId(cleanId);

        if (newUser.getPassword() == null
                || newUser.getPassword().isBlank()) {
            newUser.setPassword("1234");
        }

        if (newUser.getRole() == null
                || newUser.getRole().isBlank()) {
            newUser.setRole("STUDENT");
        }

        newUser.setFingerprintId(null);
        newUser.setFingerprintRegistered(false);
        /* An administrator adding an account approves it at the same time. */
        newUser.setStatus("ACTIVE");

        User saved = userRepository.save(newUser);

        response.put("success", true);
        response.put("message", "User added successfully.");
        response.put("user", saved.getStudentId());

        return ResponseEntity.ok(response);
    }

    // EDIT USER
    @PutMapping("/users/{studentId}")
    public ResponseEntity<Map<String, Object>> updateUser(
            @PathVariable String studentId,
            @RequestBody Map<String, String> details) {

        Map<String, Object> response = new HashMap<>();

        Optional<User> userOpt =
                userRepository.findByStudentId(studentId.trim());

        if (userOpt.isEmpty()) {
            response.put("success", false);
            response.put("message", "User not found.");
            return ResponseEntity.notFound().build();
        }

        User user = userOpt.get();

        String newId = details.get("studentId");
        String newName = details.get("name");
        String newRole = details.get("role");

        if (newId != null && !newId.isBlank()) {
            newId = newId.trim().toUpperCase();

            Optional<User> existing =
                    userRepository.findByStudentId(newId);

            if (existing.isPresent()
                    && !existing.get().getId().equals(user.getId())) {
                response.put("success", false);
                response.put("message", "User ID already exists.");
                return ResponseEntity.badRequest().body(response);
            }

            user.setStudentId(newId);
        }

        if (newName != null && !newName.isBlank()) {
            user.setName(newName.trim());
        }

        if (newRole != null && !newRole.isBlank()) {
            newRole = newRole.trim().toUpperCase();

            if (!newRole.equals("STUDENT")
                    && !newRole.equals("LECTURER")
                    && !newRole.equals("ADMIN")) {
                response.put("success", false);
                response.put("message", "Invalid user role.");
                return ResponseEntity.badRequest().body(response);
            }

            user.setRole(newRole);
        }

        userRepository.save(user);

        response.put("success", true);
        response.put("message", "User updated successfully.");

        return ResponseEntity.ok(response);
    }

    // DELETE USER
    @DeleteMapping("/users/{studentId}")
    public ResponseEntity<Map<String, Object>> deleteUser(
            @PathVariable String studentId) {

        Map<String, Object> response = new HashMap<>();

        Optional<User> userOpt =
                userRepository.findByStudentId(studentId.trim());

        if (userOpt.isEmpty()) {
            response.put("success", false);
            response.put("message", "User not found.");
            return ResponseEntity.notFound().build();
        }

        userRepository.delete(userOpt.get());

        response.put("success", true);
        response.put("message", "User deleted successfully.");

        return ResponseEntity.ok(response);
    }

    // REGISTER FINGERPRINT
    @PostMapping("/users/{studentId}/fingerprint")
    public ResponseEntity<Map<String, Object>> registerFingerprint(
            @PathVariable String studentId,
            @RequestBody(required = false)
            Map<String, String> payload) {

        Map<String, Object> response = new HashMap<>();

        Optional<User> userOpt =
                userRepository.findByStudentId(studentId.trim());

        if (userOpt.isEmpty()) {
            response.put("success", false);
            response.put("message",
                    "User not found: " + studentId);
            return ResponseEntity.badRequest().body(response);
        }

        User user = userOpt.get();

        String newFpId =
                (payload != null
                && payload.get("fingerprintId") != null
                && !payload.get("fingerprintId").isBlank())
                ? payload.get("fingerprintId")
                : "FP-" + user.getStudentId() + "-VERIFIED";

        user.setFingerprintId(newFpId);
        user.setFingerprintRegistered(true);

        userRepository.save(user);

        response.put("success", true);
        response.put("fingerprintId", user.getFingerprintId());
        response.put("message",
                "Fingerprint registered in database for "
                + user.getName());

        return ResponseEntity.ok(response);
    }
}
