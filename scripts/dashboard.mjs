import {historyURL} from './history-db.mjs';
import {startDashboard} from '../dist/server.js';
let database;
try{database=historyURL()}catch{console.warn('History unavailable. Run npm run history:setup to check PostgreSQL.')}
startDashboard(database);
