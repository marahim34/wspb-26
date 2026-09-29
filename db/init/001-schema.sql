CREATE TABLE if NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    description TEXT NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    date DATE NOT NULL
);

INSERT INTO categories (name) VALUES ('Groceries'), ('Transport');

INSERT INTO expenses (description, amount, date) VALUES 
('Grocery', 42.50, '2026-09-01'),
('Bus ticket', 3.20, '2024-09-03');
