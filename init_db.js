const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

const createTables = async () => {
    const query = `
    -- Delete the old tables so we can start fresh
    DROP TABLE IF EXISTS service_hours;
    DROP TABLE IF EXISTS fines;
    DROP TABLE IF EXISTS attendance;
    DROP TABLE IF EXISTS users;

    CREATE TABLE users (
        user_id SERIAL PRIMARY KEY,
        first_name VARCHAR(50) NOT NULL,
        last_name VARCHAR(50) NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        role VARCHAR(20) DEFAULT 'member'
    );

    CREATE TABLE attendance (
        attendance_id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(user_id) ON DELETE CASCADE,
        event_name VARCHAR(100) NOT NULL,
        event_date DATE DEFAULT CURRENT_DATE,
        status VARCHAR(20) NOT NULL
    );

    CREATE TABLE fines (
        fine_id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(user_id) ON DELETE CASCADE,
        amount DECIMAL(10, 2) NOT NULL,
        reason TEXT NOT NULL,
        is_paid BOOLEAN DEFAULT FALSE,
        issued_date DATE DEFAULT CURRENT_DATE
    );

    CREATE TABLE service_hours (
        hour_id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(user_id) ON DELETE CASCADE,
        hours_count DECIMAL(5, 2) NOT NULL,
        description TEXT,
        status VARCHAR(20) DEFAULT 'pending',
        submission_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
    `;

    try {
        await pool.query(query);
        console.log("Success! All tables created.");
    } catch (err) {
        console.error("Error creating tables:", err);
    } finally {
        pool.end();
    }
};

createTables();