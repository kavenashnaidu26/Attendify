package com.attendify.backend.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true)
    private String studentId;
    private String name;
    private String password;
    private String role; // "STUDENT", "LECTURER", or "ADMIN"

    /* Profile details captured by the sign-up form. They are optional for
       accounts created by an administrator, so every one of them may be null. */
    private String email;
    private String phone;
    private String programme;        // students
    private Integer yearOfStudy;     // students
    private String intake;           // students, e.g. "Jan 2024"
    private String department;       // lecturers
    private String office;           // lecturers

    /* "ACTIVE" or "PENDING". A self-registered account starts PENDING and is
       refused at sign-in until an administrator approves it.
       Nullable on purpose: H2's ddl-auto=update cannot add a NOT NULL column to
       a table that already has rows, and rows written before this column
       existed simply read as ACTIVE through getStatus(). */
    private String status = "ACTIVE";

    // Fingerprint Biometric Data stored in database
    private String fingerprintId;         // e.g., "FP-STU001-8F92A"
    private boolean fingerprintRegistered;

    public User() {}

    public User(String studentId, String name, String password, String role) {
        this(studentId, name, password, role, "FP-" + studentId + "-VERIFIED", true);
    }

    public User(String studentId, String name, String password, String role, String fingerprintId, boolean fingerprintRegistered) {
        this.studentId = studentId;
        this.name = name;
        this.password = password;
        this.role = role;
        this.fingerprintId = fingerprintId;
        this.fingerprintRegistered = fingerprintRegistered;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }

    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }

    public String getProgramme() { return programme; }
    public void setProgramme(String programme) { this.programme = programme; }

    public Integer getYearOfStudy() { return yearOfStudy; }
    public void setYearOfStudy(Integer yearOfStudy) { this.yearOfStudy = yearOfStudy; }

    public String getIntake() { return intake; }
    public void setIntake(String intake) { this.intake = intake; }

    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = department; }

    public String getOffice() { return office; }
    public void setOffice(String office) { this.office = office; }

    public String getStatus() { return status == null ? "ACTIVE" : status; }
    public void setStatus(String status) { this.status = status; }

    /* Null-safe: rows written before the status column existed read as ACTIVE. */
    public boolean isPending() { return "PENDING".equalsIgnoreCase(getStatus()); }

    public String getFingerprintId() { return fingerprintId; }
    public void setFingerprintId(String fingerprintId) { this.fingerprintId = fingerprintId; }

    public boolean isFingerprintRegistered() { return fingerprintRegistered; }
    public void setFingerprintRegistered(boolean fingerprintRegistered) { this.fingerprintRegistered = fingerprintRegistered; }
}
