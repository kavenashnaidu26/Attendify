package com.attendify.backend.repositories;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.attendify.backend.models.AttendanceSession;

public interface AttendanceSessionRepository extends JpaRepository<AttendanceSession, Long> {

    Optional<AttendanceSession> findFirstByLecturerIdAndStatusOrderByIdDesc(
            String lecturerId, String status);

    List<AttendanceSession> findByStatus(String status);

    Optional<AttendanceSession> findFirstByStatusOrderByIdDesc(String status);

    // Find the session a timetable entry already opened on a given day
    Optional<AttendanceSession> findFirstByClassSchedule_IdAndStartTimeBetween(
            Long classScheduleId, LocalDateTime startOfDay, LocalDateTime endOfDay);

    // Active sessions that were opened by the timetable rather than by hand
    List<AttendanceSession> findByStatusAndClassScheduleIsNotNull(String status);
}