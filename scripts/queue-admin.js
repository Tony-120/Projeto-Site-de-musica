'use strict';
// Authorized local operator only, never exposed by HTTP.
const { database, setupQueue, listDead, retryDead } = require('../shared/storage');
const { UUID } = require('../shared/security');
const { audit } = require('../shared/audit');
const [action, service, id, ...extra] = process.argv.slice(2);
if (!['students','schools','bus'].includes(service) || extra.length ||
    !((action==='list-dead' && !id) || (action==='retry' && UUID.test(id || '')))) {
  console.error('Usage: node scripts/queue-admin.js list-dead students|schools|bus\n       node scripts/queue-admin.js retry students|schools|bus EVENT_UUID');
  process.exit(2);
}
const db = database(service);
try {
  setupQueue(db);
  if (action === 'list-dead') console.log(JSON.stringify(listDead(db),null,2));
  else if (retryDead(db,id)) audit(service,'event_requeued','success',{eventId:id});
  else { console.error('No dead-letter event with that ID.'); process.exitCode=1; }
} finally { db.close(); }
