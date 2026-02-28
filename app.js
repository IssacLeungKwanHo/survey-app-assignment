const express = require('express');
const bodyParser = require('body-parser');
const { CosmosClient } = require('@azure/cosmos');
require('dotenv').config();
const app = express();
const port = 3000;

const connectionString = process.env.COSMOS_CONNECTION_STRING;

if (!connectionString) {
  console.error("Error");
  process.exit(1);  
}
const client = new CosmosClient(connectionString);
const databaseId = 'surveyDB';
const containerId = 'responses';

async function initDB() {
  const { database } = await client.databases.createIfNotExists({ id: databaseId });
  await database.containers.createIfNotExists({ id: containerId, partitionKey: { paths: ['/id'] } });
}
initDB().catch(console.error);

app.use(bodyParser.urlencoded({ extended: true }));
app.set('view engine', 'ejs');
app.set('views', __dirname + '/views');
app.use('/node_modules', express.static(__dirname + '/node_modules'));
app.use(express.static(__dirname + '/public'))

app.get('/', (req, res) => {
  res.send(`
    <!doctype html>
    <html lang="en" class="h-100">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Assignment 1: Gym Survey</title>
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
      <style>
        body {
          text-shadow: 0 .05rem .1rem rgba(0, 0, 0, .5);
          box-shadow: inset 0 0 5rem rgba(0, 0, 0, .5);
        }
        .cover-container {
          max-width: 42em;
        }
        .nav-masthead .nav-link {
          color: rgba(255, 255, 255, .5);
          border-bottom: .25rem solid transparent;
        }
        .nav-masthead .nav-link:hover,
        .nav-masthead .nav-link:focus {
          border-bottom-color: rgba(255, 255, 255, .25);
        }
        .nav-masthead .nav-link + .nav-link {
          margin-left: 1rem;
        }
        .nav-masthead .active {
          color: #fff;
          border-bottom-color: #fff;
        }
      </style>
    </head>
    <body class="d-flex h-100 text-center text-bg-dark">
      <div class="cover-container d-flex w-100 h-100 p-3 mx-auto flex-column">
        <header class="mb-auto">
          <div>
            <h3 class="float-md-start mb-0">Gym Survey</h3>
            <nav class="nav nav-masthead justify-content-center float-md-end">
              <a class="nav-link fw-bold py-1 px-0 active" aria-current="page" href="/">Home</a>
              <a class="nav-link fw-bold py-1 px-0" href="/survey">Survey</a>
              <a class="nav-link fw-bold py-1 px-0" href="/chart1">Chart 1</a>
              <a class="nav-link fw-bold py-1 px-0" href="/chart2">Chart 2</a>
              <a class="nav-link fw-bold py-1 px-0" href="/chart3">Chart 3</a>
            </nav>
          </div>
        </header>
        <main class="px-3">
          <h1>Assignment 1: Gym Survey</h1>
          <p class="lead">This is an online survey system for gym exercise preference.</p>
          <p class="lead">
            <a href="/survey" class="btn btn-lg btn-light fw-bold border-white bg-white">Start Survey</a>
          </p>
        </main>
        <footer class="mt-auto text-white-50">
          <p>Assignment 1 for ITEC3015</p>
        </footer>
      </div>
      <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
    </body>
    </html>
  `);
});

app.get('/survey', (req, res) => {
  res.render('survey');
});

app.post('/submit', async (req, res) => {
  const data = { ...req.body, id: Date.now().toString() }; 
  console.log('Submitted:', data);

  const container = client.database(databaseId).container(containerId);
  await container.items.create(data).catch(console.error);

  res.send(`
    <h1 style="text-align:center; margin-top:100px; color:green;">
      Thanks for submitting!<br><br>
      View visualizations:<br>
      <a href="/chart1">Pie Chart (Favorite Exercises)</a><br>
      <a href="/chart2">Bar Chart (Hours by Age)</a><br>
      <a href="/chart3">Line Chart (Gym Hours by Favorite Exercises)</a>
    </h1>
  `);
});

async function getData() {
  const container = client.database(databaseId).container(containerId);
  const { resources } = await container.items.query('SELECT * FROM c').fetchAll();
  return resources;
}

// chart1
app.get('/chart1', async (req, res) => {
  const data = await getData();
  const pieData = data.reduce((acc, item) => {
    acc[item.favoriteExercise] = (acc[item.favoriteExercise] || 0) + 1;
    return acc;
  }, {});
  const pieArray = Object.keys(pieData).map(key => ({ category: key, value: pieData[key] }));
  res.render('chart1', { data: pieArray });
});

//chart2
app.get('/chart2', async (req, res) => {
  const data = await getData();
  const barData = data.reduce((acc, item) => {
    if (!acc[item.ageGroup]) acc[item.ageGroup] = { total: 0, count: 0 };
    acc[item.ageGroup].total += parseFloat(item.weeklyHours);
    acc[item.ageGroup].count++;
    return acc;
  }, {});
  const barArray = Object.keys(barData).map(key => ({
    category: key,
    value: barData[key].total / barData[key].count
  }));
  res.render('chart2', { data: barArray });
});

//chart3
app.get('/chart3', async (req, res) => {
  const data = await getData();
  const grouped = data.reduce((acc, item) => {
    if (!acc[item.favoriteExercise]) acc[item.favoriteExercise] = { total: 0, count: 0 };
    acc[item.favoriteExercise].total += parseFloat(item.weeklyHours);
    acc[item.favoriteExercise].count++;
    return acc;
  }, {});

  const lineData = Object.keys(grouped).sort().map(ex => ({
    exercise: ex,
    value: grouped[ex].total / grouped[ex].count
  }));

  res.render('chart3', { data: lineData });
});

app.listen(port, () => {
  console.log(`sever: http://localhost:${port}`);
});