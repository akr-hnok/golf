// The film has a folder of its own now. This is only so that the old command still works
console.log('The film tool has moved: node film/film.js'); require('../film/film.js').main().catch(e => { console.error(e.message); process.exit(1); });
