create table users (
    id uuid primary key default gen_random_uuid(),
    email text not null unique,
    password_hash text not null,
    telegram_user_id bigint not null unique,
    created_at timestamptz not null default now(),

    check (email = lower(btrim(email)))
);

create table registration_requests (
    id uuid primary key default gen_random_uuid(),

    email text not null,
    password_hash text not null,
    start_token_hash text not null unique,

    telegram_user_id bigint,
    telegram_chat_id bigint,

    code_hash text,
    attempts integer not null default 0 check (attempts >= 0),

    expires_at timestamptz not null,
    code_expires_at timestamptz,
    last_sent_at timestamptz,
    completed_at timestamptz,
    created_at timestamptz not null default now(),

    check (email = lower(btrim(email))),
    check (expires_at > created_at),
    check (code_expires_at <= expires_at)
);

