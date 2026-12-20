const fs = require('fs');
const file = 'E:/DOC/our-church/st-michael-church/frontend-admin/js/accounting.js';
let js = fs.readFileSync(file, 'utf8');

// Fix all remaining bare querySelector calls for the submit button inside addTransaction
// Pattern: querySelector('#transaction-form button[type="submit"]') without null guard
// These appear in validation early-return blocks

const lines = js.split('\n');
let fixed = 0;

for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  // Find lines that do querySelector for submit button and then immediately access .disabled or .textContent
  if (l.includes("querySelector('#transaction-form button[type=\"submit\"]')") &&
      !l.includes('||') && !l.includes('if (submitBtn)') && !l.includes('const submitBtn')) {
    // This is a bare assignment like: const submitBtn = querySelector(...)
    // Check if next lines access it without null guard
    if (lines[i+1] && lines[i+1].includes('submitBtn.disabled')) {
      lines[i]   = l; // keep as-is, it's a local const
      lines[i+1] = lines[i+1].replace('submitBtn.disabled = false;', 'if (submitBtn) submitBtn.disabled = false;');
      if (lines[i+2] && lines[i+2].includes('submitBtn.textContent')) {
        lines[i+2] = lines[i+2].replace(/submitBtn\.textContent = .*/, 'if (submitBtn) ' + lines[i+2].trim());
      }
      fixed++;
    }
  }
}

if (fixed > 0) {
  js = lines.join('\n');
  console.log('Fixed', fixed, 'validation submitBtn accesses');
} else {
  console.log('No additional fixes needed');
}

fs.writeFileSync(file, js, 'utf8');

const { execSync } = require('child_process');
try {
  execSync('node --check "' + file + '"', { stdio: 'pipe' });
  console.log('Syntax OK');
} catch(e) {
  console.error('Syntax error:', e.stderr.toString().substring(0, 300));
}
