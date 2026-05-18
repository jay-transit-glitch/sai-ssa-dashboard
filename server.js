const express = require('express');
const app = express();
const path = require('path');
const session = require('express-session');
require('dotenv').config();

const memberController = require('./controllers/memberController');

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET || 'sai-sisterhood-secret',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false }
}));

const isAuthenticated = (req, res, next) => {
    if (req.session.loggedIn) {
        return next();
    }
    res.redirect('/login');
};

app.get('/', (req, res) => {
    res.redirect('/dashboard');
});

// Login Routes
app.get('/login', (req, res) => {
    res.render('login');
});

app.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (username === process.env.ADMIN_USERNAME && password === process.env.ADMIN_PASSWORD) {
        req.session.loggedIn = true;
        res.redirect('/dashboard');
    } else {
        res.send('Invalid login. <a href="/login">Try again</a>');
    }
});

// Protected Dashboard & Actions Routes
app.get('/dashboard', isAuthenticated, memberController.getDashboard);
app.post('/issue-fine', isAuthenticated, memberController.issueFine);
app.post('/log-hours', isAuthenticated, memberController.logHours);
app.post('/mark-attendance', isAuthenticated, memberController.markAttendance);
app.post('/add-sister', isAuthenticated, memberController.addSister);
app.post('/remove-sister/:user_id', isAuthenticated, memberController.removeSister);
app.get('/export-report', memberController.exportReport);
app.get('/sister/:id', memberController.getSisterProfile);
app.post('/pay-fine/:fine_id', memberController.payFine);

// Logout
app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
