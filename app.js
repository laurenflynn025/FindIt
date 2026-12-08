import express from 'express';
const app = express();
import session from 'express-session';
import exphbs from 'express-handlebars';
import configRoutes from './routes/index.js';
import {requestLogger, attachNavData} from './middleware.js';
import {ensureIndexes} from './data/index.js';

app.use(express.json());
app.use(express.urlencoded({extended: true}));

app.use('/public', express.static('public'));

app.use(
   session({
      name: 'FindItSession',
      secret: 'some secret string!',
      resave: false,
      saveUninitialized: false
   })
);

app.use(requestLogger);
app.use(attachNavData);

app.engine(
  'handlebars',
  exphbs.engine({defaultLayout: 'main', partialsDir: 'views/partials'})
);

app.set('view engine', 'handlebars');

configRoutes(app);

// 2dsphere/text indexes for reports and unique keys for matches and conversations
await ensureIndexes();


app.listen(3000, () => {
  console.log("We've now got a server!");
  console.log('Your routes will be running on http://localhost:3000');
});
