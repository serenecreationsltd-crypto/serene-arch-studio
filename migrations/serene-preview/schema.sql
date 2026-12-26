CREATE TABLE profiles(uid TEXT PRIMARY KEY, role TEXT CHECK(role IN ('professional','client')),name TEXT NOT NULL,qualification TEXT, approved INTEGER DEFAULT 0);
CREATE TABLE jobs(id TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES profiles(uid),kind TEXT NOT NULL,ref TEXT NOT NULL,payload TEXT NOT NULL, state TEXT DEFAULT 'pending_review',UNIQUE(uid,kind,ref));
CREATE TABLE tenders(url TEXT PRIMARY KEY,title TEXT NOT NULL,closes INTEGER NOT NULL);
CREATE INDEX tender_dates ON tenders(closes);
CREATE TABLE offers(sku TEXT PRIMARY KEY,amount INTEGER NOT NULL CHECK(amount>0),active INTEGER DEFAULT 0);
