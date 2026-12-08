
document.addEventListener("DOMContentLoaded", function () {
    const tableBody = document.getElementById("today-classes-body");

    if (!tableBody || typeof timetableData === "undefined") {
        return;
    }

    // Get today's weekday using Malaysia time
    const today = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        timeZone: "Asia/Kuala_Lumpur"
    });

    const todayClasses = timetableData.filter(function (classItem) {
        return classItem.day === today;
    });

    if (todayClasses.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4">No classes scheduled for today.</td>
            </tr>
        `;
        return;
    }

    tableBody.innerHTML = "";

    todayClasses.forEach(function (classItem) {

        // Display timetable times directly without browser timezone conversion
        const formatTime = function (time) {
            const parts = String(time || "00:00").split(":");
            let hour = Number(parts[0]);
            const minute = parts[1] || "00";

            const period = hour >= 12 ? "PM" : "AM";

            hour = hour % 12;
            hour = hour === 0 ? 12 : hour;

            return hour + ":" + minute + " " + period;
        };

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>
                <strong>${classItem.subject}</strong><br>
                ${classItem.subjectCode}
            </td>
            <td>${classItem.classroom}</td>
            <td>${formatTime(classItem.startTime)} - ${formatTime(classItem.endTime)}</td>
            <td>Scheduled</td>
        `;

        tableBody.appendChild(row);
    });
});
