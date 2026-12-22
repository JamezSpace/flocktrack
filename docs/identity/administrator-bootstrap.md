# Administrator bootstrap and trusted initiators

[Identity documentation](README.md)

Migration `005_support_system_initiators.sql` introduces `USER` and `SYSTEM` initiators for provisioning operations and invitations. A USER initiator requires a valid user foreign key; a SYSTEM initiator requires a null user ID. The domain represents this as a discriminated union. User invitation and role assignment audit fields may be null for system-originated provisioning.

The first administrator cannot be invited by an existing administrator. The standalone `scripts/bootstrap-admin.ts` therefore invokes the same provisioning service with a trusted SYSTEM initiator and the ADMIN role. It validates input, holds a PostgreSQL session advisory lock, checks for existing administrators or prior administrator provisioning operations, provisions the identity and sends the initial invitation. Resources are released in cleanup. No public endpoint accepts a SYSTEM initiator.

The bootstrap guard is deliberately conservative: a prior admin operation may block another bootstrap even if it is compensated. Inspect existing records rather than bypassing the guard. A failed first-admin invitation requires an operator recovery path because no active administrator may yet exist. That recovery mechanism remains outstanding.


## Running the bootstrap

Set `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_FIRST_NAME` and `BOOTSTRAP_ADMIN_LAST_NAME` in the API environment. Ensure migrations, Firebase and email provider configuration are ready. Run `pnpm bootstrap:admin` from the API directory (assuming the configured package script).

The bootstrap script uses the shared composition function and releases its dedicated advisory-lock connection and other resources on exit. Its session lock coordinates bootstrap callers; it is distinct from provisioning leases. Never expose bootstrap over HTTP or place credentials in documentation.

On success, the account is pending until [activation](account-activation.md). If provisioning is pending or an invitation fails, inspect durable records instead of creating another admin or deleting accounts blindly. The live first-admin happy path has been verified; recovery scenarios have not.
