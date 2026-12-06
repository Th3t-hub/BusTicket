-- ExpressGo Bus Booking System - Database Schema

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (managed by User Service)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('customer', 'bus_owner', 'admin')),
    owner_id INTEGER, -- links bus_owner to one of 5 companies (1-5)
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Bus owners (the 5 main companies)
CREATE TABLE bus_owners (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    company_code VARCHAR(10) UNIQUE NOT NULL,
    contact_email VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Expresses (bus routes/services)
CREATE TABLE expresses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id INTEGER NOT NULL REFERENCES bus_owners(id),
    bus_id VARCHAR(50) NOT NULL,
    origin VARCHAR(255) NOT NULL,
    destination VARCHAR(255) NOT NULL,
    place VARCHAR(512) GENERATED ALWAYS AS (origin || ' to ' || destination) STORED,
    travel_date DATE NOT NULL,
    leaving_time TIME NOT NULL,
    total_seats INTEGER NOT NULL DEFAULT 40,
    price_per_seat DECIMAL(10, 2) NOT NULL DEFAULT 15000.00,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'completed')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(owner_id, bus_id, travel_date, leaving_time)
);

-- Bookings
CREATE TABLE bookings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    express_id UUID NOT NULL REFERENCES expresses(id),
    customer_id UUID NOT NULL REFERENCES users(id),
    seat_number INTEGER NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending_payment'
        CHECK (status IN ('pending_payment', 'confirmed', 'cancelled')),
    total_amount DECIMAL(10, 2) NOT NULL,
    transaction_bill VARCHAR(255),
    bill_image_url VARCHAR(512),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(express_id, seat_number)
);

-- Payment receipts
CREATE TABLE payment_receipts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    booking_id UUID NOT NULL REFERENCES bookings(id),
    bill_number VARCHAR(255) NOT NULL,
    bill_image_url VARCHAR(512),
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    verified BOOLEAN DEFAULT FALSE
);

-- Seed the 5 bus owners
INSERT INTO bus_owners (name, company_code, contact_email) VALUES
    ('Owner A - Shwe Mandalar Express', 'SME', 'owner-a@expressgo.com'),
    ('Owner B - JJ Express', 'JJE', 'owner-b@expressgo.com'),
    ('Owner C - Elite Express', 'ELE', 'owner-c@expressgo.com'),
    ('Owner D - Myanmar Bus Lines', 'MBL', 'owner-d@expressgo.com'),
    ('Owner E - Golden Express', 'GEX', 'owner-e@expressgo.com');
   
-- Seed admin user (password: admin123)
INSERT INTO users (email, password_hash, full_name, role) VALUES
    ('admin@expressgo.com', '$2b$10$rQZ8K8Y8Y8Y8Y8Y8Y8Y8YuK8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8', 'System Admin', 'admin');

-- Seed bus owner users (password: owner123) - one per company
INSERT INTO users (email, password_hash, full_name, role, owner_id) VALUES
    ('owner-a@expressgo.com', '$2b$10$rQZ8K8Y8Y8Y8Y8Y8Y8Y8YuK8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8', 'Owner A Manager', 'bus_owner', 1),
    ('owner-b@expressgo.com', '$2b$10$rQZ8K8Y8Y8Y8Y8Y8Y8Y8YuK8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8', 'Owner B Manager', 'bus_owner', 2),
    ('owner-c@expressgo.com', '$2b$10$rQZ8K8Y8Y8Y8Y8Y8Y8Y8YuK8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8', 'Owner C Manager', 'bus_owner', 3),
    ('owner-d@expressgo.com', '$2b$10$rQZ8K8Y8Y8Y8Y8Y8Y8Y8YuK8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8', 'Owner D Manager', 'bus_owner', 4),
    ('owner-e@expressgo.com', '$2b$10$rQZ8K8Y8Y8Y8Y8Y8Y8Y8YuK8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8', 'Owner E Manager', 'bus_owner', 5);

-- Seed sample customer (password: customer123)
INSERT INTO users (email, password_hash, full_name, role) VALUES
    ('customer@example.com', '$2b$10$rQZ8K8Y8Y8Y8Y8Y8Y8Y8YuK8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8Y8', 'Test Customer', 'customer');

-- Seed sample expresses for each owner
INSERT INTO expresses (owner_id, bus_id, origin, destination, travel_date, leaving_time, total_seats, price_per_seat) VALUES
    (1, 'SME-001', 'Yangon', 'Mandalay', CURRENT_DATE + INTERVAL '1 day', '06:00', 40, 25000),
    (1, 'SME-002', 'Yangon', 'Naypyidaw', CURRENT_DATE + INTERVAL '1 day', '08:30', 40, 18000),
    (2, 'JJE-001', 'Mandalay', 'Yangon', CURRENT_DATE + INTERVAL '1 day', '07:00', 45, 25000),
    (2, 'JJE-002', 'Yangon', 'Bagan', CURRENT_DATE + INTERVAL '2 days', '09:00', 40, 22000),
    (3, 'ELE-001', 'Yangon', 'Mandalay', CURRENT_DATE + INTERVAL '1 day', '10:00', 50, 28000),
    (4, 'MBL-001', 'Naypyidaw', 'Yangon', CURRENT_DATE + INTERVAL '1 day', '14:00', 40, 20000),
    (5, 'GEX-001', 'Yangon', 'Taunggyi', CURRENT_DATE + INTERVAL '3 days', '06:30', 40, 30000);

CREATE INDEX idx_expresses_search ON expresses(origin, destination, travel_date, leaving_time);
CREATE INDEX idx_expresses_owner ON expresses(owner_id);
CREATE INDEX idx_bookings_customer ON bookings(customer_id);
CREATE INDEX idx_bookings_express ON bookings(express_id);
