
package com.attendify.backend;

import com.attendify.backend.models.AttendanceRecord;
import com.attendify.backend.models.ClassSchedule;
import com.attendify.backend.models.Classroom;
import com.attendify.backend.models.User;
import com.attendify.backend.repositories.AttendanceRecordRepository;
import com.attendify.backend.repositories.ClassScheduleRepository;
import com.attendify.backend.repositories.ClassroomRepository;
import com.attendify.backend.repositories.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.time.DayOfWeek;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;

@SpringBootApplication
@EnableScheduling
public class BackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(BackendApplication.class, args);
    }

    // Initializes default data in the persistent database only if tables are empty
    @Bean
    public CommandLineRunner initData(
            ClassroomRepository classroomRepository,
            UserRepository userRepository,
            AttendanceRecordRepository attendanceRecordRepository,
            ClassScheduleRepository classScheduleRepository) {
        return args -> {
            if (classroomRepository.count() == 0) {
                classroomRepository.save(new Classroom("LAB-2-01", 2, 5.253000, 100.435000, 25.0));
                classroomRepository.save(new Classroom("DK-1", 1, 5.253250, 100.435300, 35.0));
            }

            if (userRepository.count() == 0) {
                userRepository.save(new User("STU001", "Lee Zheng Shen", "1234", "STUDENT", "FP-STU001-VERIFIED", true));
                userRepository.save(new User("STU002", "Aisyah Ahmad", "1234", "STUDENT", "FP-STU002-VERIFIED", true));
                userRepository.save(new User("LEC001", "Dr. Tan Wei Ming", "1234", "LECTURER", "FP-LEC001-VERIFIED", true));
                userRepository.save(new User("ADM001", "System Admin", "1234", "ADMIN", "FP-ADM001-VERIFIED", true));
            }

            if (attendanceRecordRepository.count() == 0) {
                /* A small, realistic history so the dashboards, the history page and
                   the lecturer report are meaningful on a fresh database. */
                attendanceRecordRepository.save(new AttendanceRecord(
                        "STU001", "Lee Zheng Shen", "LAB-2-01", "PRESENT", "FINGERPRINT",
                        "FP-STU001-VERIFIED", 1.8, 5.253010, 100.435010,
                        LocalDateTime.now(ZoneId.of("Asia/Kuala_Lumpur")).minusDays(1).withHour(9).withMinute(4)
                ));
                attendanceRecordRepository.save(new AttendanceRecord(
                        "STU001", "Lee Zheng Shen", "DK-1", "PRESENT", "FACE_ID",
                        "FACE-STU001-VERIFIED", 2.4, 5.253260, 100.435320,
                        LocalDateTime.now(ZoneId.of("Asia/Kuala_Lumpur")).minusDays(3).withHour(11).withMinute(12)
                ));
                attendanceRecordRepository.save(new AttendanceRecord(
                        "STU001", "Lee Zheng Shen", "LAB-2-01", "LATE", "FINGERPRINT",
                        "FP-STU001-VERIFIED", 3.1, 5.253040, 100.435040,
                        LocalDateTime.now(ZoneId.of("Asia/Kuala_Lumpur")).minusDays(8).withHour(14).withMinute(28)
                ));
                attendanceRecordRepository.save(new AttendanceRecord(
                        "STU001", "Lee Zheng Shen", "LAB-2-01", "PRESENT", "FINGERPRINT",
                        "FP-STU001-VERIFIED", 1.2, 5.253008, 100.435004,
                        LocalDateTime.now(ZoneId.of("Asia/Kuala_Lumpur")).minusDays(15).withHour(8).withMinute(3)
                ));
                attendanceRecordRepository.save(new AttendanceRecord(
                        "STU002", "Aisyah Ahmad", "LAB-2-01", "PRESENT", "FACE_ID",
                        "FACE-STU002-VERIFIED", 2.0, 5.253020, 100.435020,
                        LocalDateTime.now(ZoneId.of("Asia/Kuala_Lumpur")).minusDays(1).withHour(9).withMinute(7)
                ));
            }

            /* Timetable entries. The scheduler opens an attendance session by itself
               when one of these classes starts, and closes it when the class ends. */
            if (classScheduleRepository.count() == 0) {
                Classroom lab = classroomRepository.findByRoomCode("LAB-2-01")
                        .orElseThrow(() -> new IllegalStateException("LAB-2-01 classroom not found"));
                Classroom lectureRoom = classroomRepository.findByRoomCode("DK-1")
                        .orElseThrow(() -> new IllegalStateException("DK-1 classroom not found"));

                classScheduleRepository.save(createSchedule(
                        "Fundamentals of Programming", "DOP1253N", "LEC001", lab,
                        DayOfWeek.MONDAY, LocalTime.of(8, 0), LocalTime.of(10, 0)));

                classScheduleRepository.save(createSchedule(
                        "Database Management", "DSM2293N", "LEC001", lectureRoom,
                        DayOfWeek.TUESDAY, LocalTime.of(11, 0), LocalTime.of(13, 0)));

                classScheduleRepository.save(createSchedule(
                        "System Administration", "DOS1524N", "LEC001", lab,
                        DayOfWeek.WEDNESDAY, LocalTime.of(14, 0), LocalTime.of(16, 0)));
            }

            System.out.println("\n  SMART ATTENDANCE SERVER READY (GPS Location + Preferred Biometric)");
            System.out.println("  -> Local:       http://localhost:8081/");
            System.out.println("  -> Check-in:    http://localhost:8081/student/attendance.html");
            System.out.println("  -> Admin:       http://localhost:8081/admin/geofence.html");
            System.out.println("  -> DB Console:  http://localhost:8081/h2-console\n");
        };
    }

    private ClassSchedule createSchedule(
            String subject,
            String subjectCode,
            String lecturerId,
            Classroom classroom,
            DayOfWeek day,
            LocalTime start,
            LocalTime end) {

        ClassSchedule schedule = new ClassSchedule();
        schedule.setSubject(subject);
        schedule.setSubjectCode(subjectCode);
        schedule.setLecturerId(lecturerId);
        schedule.setClassroom(classroom);
        schedule.setDayOfWeek(day);
        schedule.setStartTime(start);
        schedule.setEndTime(end);
        schedule.setEnabled(true);
        return schedule;
    }
}
