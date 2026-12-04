
document.addEventListener("DOMContentLoaded", function () {
    const tableBody = document.getElementById("today-classes-body");

    if (!tableBody || typeof timetableData === "undefined") {
        return;
    }

    const today = new Date().toLocaleDateString("en-US", {
        weekday: "long"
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
        const start = new Date("2000-01-01T" + classItem.startTime);
        const end = new Date("2000-01-01T" + classItem.endTime);

        const formatTime = function (date) {
            return date.toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit"
            });
        };

        const row = document.createElement("tr");

        row.innerHTML = `
            <td>
                <strong>${classItem.subject}</strong><br>
                ${classItem.subjectCode}
            </td>
            <td>${classItem.classroom}</td>
            <td>${formatTime(start)} - ${formatTime(end)}</td>
            <td>Scheduled</td>
        `;

        tableBody.appendChild(row);
    });
});
