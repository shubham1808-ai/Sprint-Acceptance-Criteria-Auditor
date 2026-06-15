import { writeFileSync, mkdirSync } from 'node:fs';
import { config } from './config.js';
import { createAdoContext, resolveSprintPath, fetchUserStoriesMissingAC } from './ado.js';
import { buildEmail, sendEmail } from './email.js';

const DRY_RUN = process.argv.includes('--dry-run');

async function main() {
  console.log(`Project: ${config.ado.project}  |  Sprint: ${config.ado.sprint}`);

  const ctx = await createAdoContext();
  try {
    const iterationPath = await resolveSprintPath(ctx);
    console.log(`Resolved iteration path: ${iterationPath}`);

    const stories = await fetchUserStoriesMissingAC(ctx, iterationPath);
    console.log(`Found ${stories.length} user story(ies) missing Acceptance Criteria.`);

    if (stories.length === 0) {
      console.log('Nothing to report. No email sent.');
      return;
    }
    stories.forEach((s) => console.log(`  #${s.id}  ${s.title}  (${s.assignedTo})`));

    const email = buildEmail(stories, iterationPath);

    if (DRY_RUN) {
      mkdirSync('out', { recursive: true });
      writeFileSync('out/email-preview.html', email.html, 'utf8');
      console.log(`\n[DRY RUN] Email NOT sent.`);
      console.log(`  Subject: ${email.subject}`);
      console.log(`  To: ${config.mail.to.join(', ')}`);
      console.log(`  Preview written to out/email-preview.html`);
      return;
    }

    await sendEmail(email);
    console.log(`Email sent to: ${config.mail.to.join(', ')}`);
  } finally {
    await ctx.dispose();
  }
}

main().catch((err) => {
  console.error('\nFailed:', err.message);
  process.exit(1);
});
