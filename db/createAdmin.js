/**
 * db/createAdmin.js
 * -----------------
 * Interactive CLI script to securely create an administrator account.
 * Prompts for details in the terminal and hides the password as you type.
 * Usage: npm run db:admin
 */

const readline = require('readline');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

const BCRYPT_ROUNDS = 12;

/**
 * Prompts for standard visible text input from the terminal.
 */
function promptText(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

/**
 * Prompts for a password in the terminal without showing characters on screen.
 * Displays '*' for each typed character when running in an interactive TTY.
 */
function promptHidden(question) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;

    stdout.write(question);

    // Fallback if stdin is not a TTY (e.g., piped input)
    if (!stdin.isTTY) {
      let buffered = '';
      stdin.setEncoding('utf8');
      stdin.resume();
      const onData = (chunk) => {
        buffered += chunk;
        if (buffered.includes('\n') || buffered.includes('\r')) {
          stdin.removeListener('data', onData);
          stdin.pause();
          stdout.write('\n');
          resolve(buffered.split(/\r?\n/)[0]);
        }
      };
      stdin.on('data', onData);
      return;
    }

    let password = '';
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const cleanup = () => {
      stdin.removeListener('data', onKey);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
    };

    const onKey = (ch) => {
      for (let i = 0; i < ch.length; i += 1) {
        const code = ch.charCodeAt(i);

        // Ctrl+C -> abort cleanly
        if (code === 3) {
          cleanup();
          stdout.write('\nCancelled.\n');
          reject(new Error('Cancelled by user'));
          return;
        }

        // Enter (\r or \n) -> finish
        if (code === 13 || code === 10) {
          cleanup();
          stdout.write('\n');
          resolve(password);
          return;
        }

        // Backspace / Delete
        if (code === 8 || code === 127) {
          if (password.length > 0) {
            password = password.slice(0, -1);
            stdout.write('\b \b');
          }
          continue;
        }

        // Ignore ANSI escape sequences (e.g., arrow keys)
        if (code === 27) {
          break;
        }

        // Append printable characters
        if (code >= 32) {
          password += ch[i];
          stdout.write('*');
        }
      }
    };

    stdin.on('data', onKey);
  });
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function main() {
  console.log('=== Create Administrator Account ===');

  try {
    const fullName = await promptText('Admin full name: ');
    if (fullName.length < 2 || fullName.length > 120) {
      throw new Error('Full name must be between 2 and 120 characters.');
    }

    const email = (await promptText('Admin email: ')).toLowerCase();
    if (!isValidEmail(email)) {
      throw new Error('Please enter a valid email address.');
    }

    const password = await promptHidden('Admin password (min 8 chars, hidden): ');
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    const confirmPassword = await promptHidden('Confirm admin password (hidden): ');
    if (password !== confirmPassword) {
      throw new Error('Passwords do not match.');
    }

    const existing = await pool.query(
      'SELECT id, role FROM users WHERE LOWER(email) = LOWER($1)',
      [email]
    );

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    if (existing.rowCount > 0) {
      const answer = await promptText(
        `An account with "${email}" already exists (role: ${existing.rows[0].role}). Update password & set role to admin? (y/N): `
      );

      if (answer.toLowerCase() !== 'y') {
        console.log('No changes made.');
        return;
      }

      const updated = await pool.query(
        `UPDATE users
         SET full_name = $1, password_hash = $2, role = 'admin'
         WHERE id = $3
         RETURNING id, full_name, email, role, created_at`,
        [fullName, passwordHash, existing.rows[0].id]
      );

      console.log('Admin account updated:', updated.rows[0]);
      return;
    }

    const inserted = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       RETURNING id, full_name, email, role, created_at`,
      [fullName, email, passwordHash]
    );

    console.log('Admin account created successfully:', inserted.rows[0]);
  } catch (err) {
    if (err.message !== 'Cancelled by user') {
      console.error('Error:', err.message);
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

main();
