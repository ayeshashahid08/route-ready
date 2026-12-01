// Small writers for the inbox and the audit log. They take a connection so they can
// run inside the caller's transaction (if the main change rolls back, so do these).

async function notify(conn, userIds, message, planId = null) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  await conn.query(
    'INSERT INTO notifications (user_id, plan_id, message) VALUES ?',
    [ids.map((id) => [id, planId, message.slice(0, 255)])]
  );
}

async function audit(conn, actorId, action, entityType, entityId, details = null) {
  await conn.query(
    'INSERT INTO audit_log (actor_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    [actorId, action, entityType, entityId === null ? null : String(entityId), details ? JSON.stringify(details) : null]
  );
}

async function headIds(conn) {
  const [rows] = await conn.query(
    `SELECT r.user_id FROM user_roles r JOIN users u ON u.user_id = r.user_id
     WHERE r.role = 'head' AND u.is_active`
  );
  return rows.map((r) => r.user_id);
}

module.exports = { notify, audit, headIds };
