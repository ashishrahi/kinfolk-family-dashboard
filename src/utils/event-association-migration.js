export function eventAssociationMigrationUpdate(record, legacyField) {
  const eventIds = [...(record.eventIds || []), record[legacyField]].filter(Boolean);
  const uniqueEventIds = [...new Map(eventIds.map((eventId) => [String(eventId), eventId])).values()];
  if (!uniqueEventIds.length) return null;
  return { eventIds: uniqueEventIds, unset: { [legacyField]: "" } };
}
