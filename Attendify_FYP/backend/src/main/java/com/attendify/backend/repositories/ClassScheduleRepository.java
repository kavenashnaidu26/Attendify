
package com.attendify.backend.repositories;

import java.time.DayOfWeek;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.attendify.backend.models.ClassSchedule;

public interface ClassScheduleRepository
        extends JpaRepository<ClassSchedule, Long> {

    List<ClassSchedule> findByDayOfWeekAndEnabledTrue(
            DayOfWeek dayOfWeek);

    List<ClassSchedule> findByLecturerIdAndEnabledTrue(
            String lecturerId);
}
