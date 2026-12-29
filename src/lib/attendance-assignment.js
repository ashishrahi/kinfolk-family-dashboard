import { idOf } from "@/lib/household-api";

export function assignedStaffFromProjectAssignments(assignments, projectId) {
  const staffById = new Map();
  for (const assignment of assignments) {
    if (assignment.status !== "ACTIVE" || assignment.isActive === false || !assignment.staffId) continue;
    if (projectId && idOf(assignment.projectId) !== idOf(projectId)) continue;
    if (assignment.staffId.status && assignment.staffId.status !== "ACTIVE") continue;
    if (assignment.staffId.isActive === false) continue;
    const staffId = idOf(assignment.staffId);
    if (staffId && staffId !== "[object Object]") staffById.set(staffId, assignment.staffId);
  }
  return [...staffById.values()];
}

export function changeAttendanceProject(values, projectId) {
  return { ...values, projectId, staffId: "" };
}

export function isStaffAssignedToProject(staffId, assignedStaff) {
  return Boolean(staffId) && assignedStaff.some((staff) => idOf(staff) === idOf(staffId));
}
