const nodemailer = require('nodemailer');
const { Parser } = require('json2csv');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: 'sgazetagamma@gmail.com',
        pass: 'qhpb agem thbf gzbt'
    }
});

const { Pool } = require('pg');
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

exports.issueFine = async (req, res) => {
    const { user_id, amount, reason } = req.body;
    try {
        await pool.query(
            'INSERT INTO fines (user_id, amount, reason) VALUES ($1, $2, $3)',
            [user_id, amount, reason]
        );

        const userRes = await pool.query('SELECT first_name, email FROM users WHERE user_id = $1', [user_id]);
        const sister = userRes.rows[0];

        const mailOptions = {
            from: '"ΣΑΙ Sergeant at Arms" sgazetagamma@gmail.com',
            to: sister.email,
            subject: 'New Chapter Fine Issued',
            text: `Hi ${sister.first_name},\n\nThis is a notification that a fine of $${amount} has been issued to your account for: ${reason},\n\nPlease contact the Treasurer for payment options. \n\nLove and Roses, \nSergenat at Arms`,   
        };

        await transporter.sendMail(mailOptions);

        res.redirect('/dashboard');
    } catch (err) {
        console.error(err);
        res.status(500).send("Error issuing fine or sending notification.");
    }
};

exports.payFine = async (req, res) => {
    try {
        const { fine_id } = req.params;

        await pool.query('UPDATE fines SET is_paid = true WHERE fine_id = $1', [fine_id]);

        return res.sendStatus(200);
    } catch (err) {
        console.error(err);
        res.status(500).send("Error updating payment status.");
    }
};

exports.getDashboard = async (req, res) => {
    try {
        const sistersRes = await pool.query('SELECT * FROM users ORDER BY last_name ASC');
        const finesRes = await pool.query(`
            SELECT f.fine_id, u.first_name, u.last_name, f.amount, f.reason, f.issued_date 
            FROM fines f
            JOIN users u ON f.user_id = u.user_id
            WHERE f.is_paid = false
            ORDER BY f.issued_date DESC
        `);
        
        const hoursRes = await pool.query(`
            SELECT service_hours.*, users.first_name, users.last_name 
            FROM service_hours JOIN users ON service_hours.user_id = users.user_id 
            ORDER BY submission_date DESC
        `);

        const totalFines = await pool.query('SELECT SUM(amount) FROM fines WHERE is_paid = false');
        const totalHours = await pool.query('SELECT SUM(hours_count) FROM service_hours');
        const sisterCount = await pool.query('SELECT COUNT(*) FROM users');

        res.render('index', { 
            sisters: sistersRes.rows, 
            fines: finesRes.rows,
            hours: hoursRes.rows,
            stats: {
                fines: totalFines.rows[0].sum || 0,
                hours: totalHours.rows[0].sum || 0,
                count: sisterCount.rows[0].count || 0
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).send("Error loading dashboard");
    }
};

exports.logHours = async (req, res) => {
    const { user_id, hours_count, description } = req.body;
    try {
        await pool.query(
            'INSERT INTO service_hours (user_id, hours_count, description) VALUES ($1, $2, $3)',
            [user_id, hours_count, description]
        );
        res.redirect('/dashboard');
    } catch (err) {
        console.error(err);
        res.status(500).send("Error logging hours");
    }
};

exports.markAttendance = async (req, res) => {
    const { user_id, event_name } = req.body;
    try {
        await pool.query(
            'INSERT INTO attendance (user_id, event_name, status) VALUES ($1, $2, $3)',
            [user_id, event_name, 'present']
        );
        res.redirect('/dashboard');
    } catch (err) {
        console.error(err);
        res.status(500).send("Error making attendance");
    }
};

exports.addSister = async (req, res) => {
    const { first_name, last_name, email } = req.body;
    try {
        await pool.query(
            'INSERT INTO users (first_name, last_name, email) VALUES ($1, $2, $3)',
            [first_name, last_name, email]
        );
        res.redirect('/dashboard');
    } catch (err) {
        console.error(err);
        res.status(500).send("Error adding sister");
    }
};

exports.removeSister = async (req, res) => {
    const { user_id } = req.params;
    try {
        await pool.query('DELETE FROM users WHERE user_id = $1', [user_id]);
        res.redirect('/dashboard');
    } catch (err) {
        console.error(err);
        res.status(500).send("Error removing sister");
    }
};

exports.exportReport = async (req, res) => {
    try {
        const [finesRes, hoursRes] = await Promise.all([
            pool.query(`
                SELECT u.first_name, u.last_name, f.amount, f.reason, f.issued_date
                FROM fines f JOIN users u ON f.user_id = u.user_id
            `),
            pool.query(`
                SELECT u.first_name, u.last_name, s.hours_count, s.description, s.submission_date
                FROM service_hours s JOIN users u ON s.user_id = u.user_id
            `)
        ]);

        const combinedReport = [];

        finesRes.rows.forEach(fine => {
            combinedReport.push({
                'First Name': fine.first_name,
                'Last Name': fine.last_name,
                'Record Type': 'Fine_Issued',
                'Value': `$${fine.amount}`,
                'Description/Reason': fine.reason,
                'Date': new Date(fine.issued_date).toLocaleDateString()
            });
        });

        hoursRes.rows.forEach(hour => {
            combinedReport.push({
                'First Name': hour.first_name,
                'Last Name': hour.last_name,
                'Record Type': 'Service Hours',
                'Value': `${hour.hours_count} hrs`,
                'Description/Reason': hour.description,
                'Date': new Date(hour.submission_date).toLocaleDateString()
            });
        });

        if (combinedReport.length === 0) {
            return res.status(400).send("No chapter data found to export.");
        }

        const fields = ['First Name', 'Last Name', 'Record Type', 'Value', 'Description/Reason', 'Date'];
        const json2csvParser = new Parser({ fields });
        const csv = json2csvParser.parse(combinedReport);

        res.header('Content-Type', 'text/csv');
        res.attachment('SAI_Master_Handover_Report_2026.csv');
        return res.send(csv);
    } catch (err) {
        console.error(err);
        res.status(500).send("Export failed");
    }
};

exports.getSisterProfile = async (req, res) => {
    try {
        const { id } = req.params;

        const sisterRes = await pool.query('SELECT * FROM users WHERE user_id = $1', [id]);

        if (sisterRes.rows.length === 0) {
            return res.status(404).send("Sister not found");
        }

        const finesRes = await pool.query('SELECT * FROM fines WHERE user_id = $1 ORDER BY issued_date DESC', [id]);
        const hoursRes = await pool.query('SELECT * FROM service_hours WHERE user_id = $1 ORDER BY submission_date DESC', [id]);

        const totalFines = finesRes.rows.reduce((sum, f) => sum + parseFloat(f.amount), 0);
        const totalHours = hoursRes.rows.reduce((sum, h) => sum + parseFloat(h.hours_count), 0);

        res.render('profile', {
            sister: sisterRes.rows[0],
            fines: finesRes.rows,
            hours: hoursRes.rows,
            totals: { fines: totalFines, hours: totalHours }
        });
    } catch (err) {
        console.error(err);
        res.status(500).send("Error loading profile");
    }
};