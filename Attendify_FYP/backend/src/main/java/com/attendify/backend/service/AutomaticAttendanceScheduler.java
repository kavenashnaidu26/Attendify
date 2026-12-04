
package com.attendify.backend.service;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.attendify.backend.models.AttendanceSession;
import com.attendify.backend.models.ClassSchedule;
import com.attendify.backend.models.Classroom;
import com.attendify.backend.repositories.AttendanceSessionRepository;
import com.attendify.backend.repositories.ClassScheduleRepository;

@Service
public class AutomaticAttendanceScheduler {

    private final ClassScheduleRepository classScheduleRepository;
    private final AttendanceSessionRepository attendanceSessionRepository;

    public AutomaticAttendanceScheduler(
            ClassScheduleRepository classScheduleRepository,
            AttendanceSessionRepository attendanceSessionRepository) {

        this.classScheduleRepository = classScheduleRepository;
        this.attendanceSessionRepository = attendanceSessionRepository;
    }

    @Scheduled(fixedRate = 30000)
    @Transactional
    public void checkClassSchedules() {

        ZoneId malaysiaZone = ZoneId.of("Asia/Kuala_Lumpur");
        LocalDateTime now = LocalDateTime.now(malaysiaZone);

        DayOfWeek today = now.getDayOfWeek();
        LocalTime currentTime = now.toLocalTime();

        LocalDateTime dayStart = LocalDate.now(malaysiaZone).atStartOfDay();
        LocalDateTime dayEnd = dayStart.plusDays(1).minusNanos(1);

        // Check today's scheduled classes
        List<ClassSchedule> schedules =
                classScheduleRepository.findByDayOfWeekAndEnabledTrue(today);

        for (ClassSchedule schedule : schedules) {

            boolean classIsRunning =
                    !currentTime.isBefore(schedule.getStartTime())
                    && currentTime.isBefore(schedule.getEndTime());

            if (classIsRunning) {

                Optional<AttendanceSession> existingSession =
                        attendanceSessionRepository
                                .findFirstByClassSchedule_IdAndStartTimeBetween(
                                        schedule.getId(), dayStart, dayEnd);

                if (existingSession.isEmpty()) {

                    Classroom classroom = schedule.getClassroom();

                    AttendanceSession session = new AttendanceSession(
                            schedule.getLecturerId(),
                            classroom.getLatitude(),
                            classroom.getLongitude(),
                            classroom.getAllowedRadius()
                    );

                    session.setClassroom(classroom);
                    session.setClassSchedule(schedule);

                    attendanceSessionRepository.save(session);

                    System.out.println(
                            "Automatic attendance started for: "
                            + schedule.getSubject()
                    );
                }
            }
        }

        // Automatically end scheduled sessions after class time
        List<AttendanceSession> activeSessions =
                attendanceSessionRepository
                        .findByStatusAndClassScheduleIsNotNull("ACTIVE");

        for (AttendanceSession session : activeSessions) {

            ClassSchedule schedule = session.getClassSchedule();

            if (schedule != null
                    && schedule.getDayOfWeek() == today
                    && !currentTime.isBefore(schedule.getEndTime())) {

                session.setStatus("ENDED");
                session.setEndTime(now);

                attendanceSessionRepository.save(session);

                System.out.println(
                        "Automatic attendance ended for: "
                        + schedule.getSubject()
                );
            }
        }
    }
}
