import express from 'express';
const app = express();
import session from 'express-session';
import exphbs from 'express-handlebars';
import configRoutes from './routes/index.js';
import {requestLogger} from './middleware.js';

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

app.engine('handlebars', exphbs.engine({defaultLayout: 'main'}));

app.set('view engine', 'handlebars');

configRoutes(app);


app.listen(3000, () => {
  console.log("We've now got a server!");
  console.log('Your routes will be running on http://localhost:3000');
});
