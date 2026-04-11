import { createModuleEvents } from '@open-mercato/shared/modules/events'

const events = [
  { id: 'customs_clearance.clearance.created', label: 'Clearance Created', entity: 'clearance', category: 'crud', clientBroadcast: true },
  { id: 'customs_clearance.clearance.updated', label: 'Clearance Updated', entity: 'clearance', category: 'crud', clientBroadcast: true },
  { id: 'customs_clearance.clearance.deleted', label: 'Clearance Deleted', entity: 'clearance', category: 'crud', clientBroadcast: true },
  { id: 'customs_clearance.clearance.parse_triggered', label: 'Clearance Parse Triggered', entity: 'clearance', category: 'lifecycle', clientBroadcast: true },
  { id: 'customs_clearance.clearance.classified', label: 'Clearance Documents Classified', entity: 'clearance', category: 'lifecycle', clientBroadcast: true },
  { id: 'customs_clearance.clearance.parsed', label: 'Clearance Parsed', entity: 'clearance', category: 'lifecycle', clientBroadcast: true },
  { id: 'customs_clearance.clearance.completed', label: 'Clearance Completed', entity: 'clearance', category: 'lifecycle', clientBroadcast: true },
  { id: 'customs_clearance.clearance.hs_suggest_started', label: 'HS Suggest Started', entity: 'clearance', category: 'lifecycle', clientBroadcast: true },
  { id: 'customs_clearance.clearance.hs_suggest_item_done', label: 'HS Suggest Item Done', entity: 'clearance', category: 'lifecycle', clientBroadcast: true },
  { id: 'customs_clearance.clearance.hs_suggest_completed', label: 'HS Suggest Completed', entity: 'clearance', category: 'lifecycle', clientBroadcast: true },
  { id: 'customs_clearance.hs_index.reindexed', label: 'HS Code Index Reindexed', entity: 'hs_index', category: 'lifecycle', clientBroadcast: false },
] as const

export const eventsConfig = createModuleEvents({
  moduleId: 'customs_clearance',
  events,
})

export const emitCustomsClearanceEvent = eventsConfig.emit

export type CustomsClearanceEventId = typeof events[number]['id']

export default eventsConfig
