interface InvitationTemplateInput {
    firstName: string;
    setupLink: string;
}

interface InvitationTemplate {
    subject: string;
    html: string;
    text: string;
}

function escapeHtml(value: string): string {
    return value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function invitationTemplate(
    input: InvitationTemplateInput
): InvitationTemplate {
    const { firstName, setupLink } = input;

    const name = escapeHtml(firstName);
    const link = escapeHtml(setupLink);

    return {
        subject: "You've been invited to FlockTrack",

        text: `
Hello ${firstName},

You've been invited to join FlockTrack.

Your account has been created. To get started,
use the link below to set up your password.

${setupLink}

If you were not expecting this invitation,
you can safely ignore this email.

The FlockTrack Team
        `.trim(),

        html: `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport"
          content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:24px;background:#f7f8fc;
             font-family:Arial,sans-serif;color:#1e293b;">

    <div style="max-width:480px;margin:24px auto;
                background:#ffffff;padding:32px;
                border:1px solid #e2e8f0;border-radius:12px;">

        <h2 style="margin:0 0 32px;color:#1e293b;">
            flocktrack
        </h2>

        <h1 style="font-size:24px;margin:0 0 24px;">
            Welcome to FlockTrack
        </h1>

        <p>Hello ${name},</p>

        <p style="line-height:1.7;">
            You've been invited to join FlockTrack.
            Your account has been created and is ready
            for you to set up.
        </p>

        <a href="${link}"
           style="display:inline-block;background:#4338ca;
                  color:#ffffff;padding:14px 24px;
                  border-radius:8px;text-decoration:none;
                  font-weight:bold;margin:16px 0;">
            Set up your account
        </a>

        <p style="font-size:13px;color:#64748b;line-height:1.7;">
            If the button doesn't work, copy and paste
            the following link into your browser:
        </p>

        <p style="font-size:12px;word-break:break-all;">
            <a href="${link}">${link}</a>
        </p>

        <hr style="border:0;border-top:1px solid #e2e8f0;
                   margin:24px 0;">

        <p style="font-size:12px;color:#64748b;">
            If you were not expecting this invitation,
            you can safely ignore this email.
        </p>

        <p style="font-size:13px;">
            The FlockTrack Team
        </p>

    </div>
</body>
</html>
        `.trim()
    };
}

export { invitationTemplate };
export type { InvitationTemplateInput, InvitationTemplate };