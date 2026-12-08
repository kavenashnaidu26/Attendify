
package com.attendify.backend.models;

import java.time.LocalDateTime;
import java.time.ZoneId;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "attendance_sessions")
public class AttendanceSession {

    private static final ZoneId MALAYSIA_ZONE =
            ZoneId.of("Asia/Kuala_Lumpur");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String lecturerId;

    // Link this attendance session to a classroom
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "classroom_id")
    private Classroom classroom;

    // Link this attendance session to the timetable entry that opened it
    // (null when a lecturer started the session by hand)
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "class_schedule_id")
    private ClassSchedule classSchedule;

    private double latitude;
    private double longitude;
    private double allowedRadius = 50.0;
    private String status;

    private LocalDateTime startTime;
    private LocalDateTime endTime;

    public AttendanceSession() {
    }

    public AttendanceSession(String lecturerId, double latitude, double longitude) {
        this.lecturerId = lecturerId;
        this.latitude = latitude;
        this.longitude = longitude;
        this.allowedRadius = 50.0;
        this.status = "ACTIVE";
        this.startTime = LocalDateTime.now(MALAYSIA_ZONE);
    }

    public AttendanceSession(String lecturerId, double latitude, double longitude, double allowedRadius) {
        this.lecturerId = lecturerId;
        this.latitude = latitude;
        this.longitude = longitude;
        this.allowedRadius = allowedRadius;
        this.status = "ACTIVE";
        this.startTime = LocalDateTime.now(MALAYSIA_ZONE);
    }

    public Long getId() {
        return id;
    }

    public String getLecturerId() {
        return lecturerId;
    }

    public Classroom getClassroom() {
        return classroom;
    }

    public void setClassroom(Classroom classroom) {
        this.classroom = classroom;
    }

    public double getLatitude() {
        return latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public double getAllowedRadius() {
        return allowedRadius;
    }

    public void setAllowedRadius(double allowedRadius) {
        this.allowedRadius = allowedRadius;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public LocalDateTime getStartTime() {
        return startTime;
    }

    public LocalDateTime getEndTime() {
        return endTime;
    }

    public void setEndTime(LocalDateTime endTime) {
        this.endTime = endTime;
    }

    public ClassSchedule getClassSchedule() {
        return classSchedule;
    }

    public void setClassSchedule(ClassSchedule classSchedule) {
        this.classSchedule = classSchedule;
    }
}
