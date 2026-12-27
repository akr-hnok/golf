// node tools/play.js: the game and a server for online play together, at http://localhost:8000. For trying things while you write them. The settings are those of server/server.js.
require('../server/server.js').run({ page:require('./files.js').files() });
