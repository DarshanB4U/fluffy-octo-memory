const cors = require('cors');
const express = require('express');
const app = express();
app.use(cors({
  origin: function (origin, callback) { callback(null, true); },
  credentials: true
}));
app.options('/test', cors());
app.post('/test', (req, res) => res.json({ok: true}));
app.listen(3005, () => console.log('started'));
