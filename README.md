# Mini Wallet Pro

MINI WALLET — COMPLETE FULL PROJECT REPAIR, DEVELOPMENT & SUPABASE INTEGRATION



I want you to complete the entire Mini Wallet project end-to-end. Do not stop after analysis, planning, UI design, or partial fixes. Inspect the entire uploaded project, fix every identified issue, implement all missing functionality, connect the correct Supabase backend, apply required SQL migrations safely, and test everything possible.



1. STRICT PROJECT AND DATABASE RULES



- Use my existing dedicated Supabase project: "bgejdwkpnrrmrraxifvn".

- Do NOT use Lovable Cloud as the final backend.

- Do NOT connect to or modify my unrelated old Bank Supabase project.

- Do NOT create another replacement database without my permission.

- Preserve all existing users, profiles, wallet balances, transactions, payment history, admin roles, and records.

- Never reset, truncate, drop, or recreate production tables to solve errors.

- Never apply destructive SQL without first explaining its impact.

- Use proper versioned migrations, safe SQL changes, rollback instructions, and verification.

- Do not expose Supabase credentials, service-role keys, OAuth secrets, or payment secrets in frontend code, logs, or public files.

- Use the existing Supabase schema and database functions wherever appropriate.

- Inspect the entire project and its configuration before editing.



2. COMPLETE FRONTEND AND WEBSITE REPAIR



Inspect every page, component, route, form, button, menu, modal, and mobile layout.



Fix:



- Broken routes and imports

- Incorrect Supabase configuration

- Missing loading, error, empty, and success states

- Buttons that do nothing

- Incomplete forms and validation

- Mobile responsiveness and UI overflow

- Duplicate requests and double-click problems

- Incorrect wallet balance display

- Incorrect transaction history

- Slow rendering and unnecessary network requests

- Authentication state problems

- Admin navigation and access control

- Any incomplete demo-only functionality



Do not remove existing useful features just to simplify the project.



Keep the existing premium dark wallet design and improve it professionally.



3. COMPLETE AUTHENTICATION



Implement and verify:



- Signup

- Login

- Logout

- Email verification

- Password reset

- Secure session management

- Protected user routes

- Protected admin routes

- Google Sign-In, if configured

- Profile creation and wallet creation after signup

- Duplicate profile/wallet prevention

- Suspended account restrictions



Never allow a normal user to access admin pages or admin data.



4. USER WALLET FEATURES



Ensure all features work with the real Supabase backend:



- Wallet balance

- Hide/show balance

- Send money

- Receive money

- User search and recipient lookup

- QR code generation

- QR payment/recipient verification

- Transaction history

- Transaction detail and receipt

- Add Money

- Notifications

- Profile and settings

- Spending analytics

- Monthly summary

- Support tickets

- Wallet activity and account security



All financial operations must use secure server-side/database functions and proper authorization.



5. NEW ADMIN WALLET CREDIT FEATURE — IMPORTANT



The admin panel must have a dedicated feature named:



Admin Wallet Credit / Send Money to User



Admin must be able to:



1. Search and select a user using email, username, handle, or user ID.

2. View the selected user's basic account information and wallet balance.

3. Enter an amount in INR.

4. Enter a custom sender/company name.

5. Enter a credit reason or message.

6. Review the information before submitting.

7. Confirm and credit the selected user's wallet.

8. See the successful transaction reference and confirmation.



Example:



Admin selects user: Rahul

Amount: ₹500

Sender Name: Amazon

Reason: Amazon Reward



After confirmation, the user's wallet balance increases by ₹500.



In the user's transaction history, show:



Amazon sent you ₹500



Transaction details must include:



- Sender/company name

- Amount

- Date and time

- Transaction reference

- Credit status

- Reason/message

- Updated wallet balance



The user should receive:



- Wallet credit notification

- Transaction history entry

- Updated balance immediately

- Optional email notification if email delivery is configured



The custom sender name must be stored securely in the transaction data and displayed consistently in user history and receipts.



The admin credit feature must use the existing SQL function:



"public.admin_credit_wallet"



Do not create a second conflicting credit function.



The database function must enforce admin/super-admin authorization even if called directly through the API.



Never allow normal users to credit their own wallets or credit another user's wallet.



6. FINANCIAL SECURITY



Review and fix:



- Wallet balance manipulation

- Unauthorized direct database updates

- Race conditions during transfers

- Duplicate transactions

- Double-credit problems

- Idempotency

- Incorrect ledger balance

- Negative balances

- Missing transaction records

- Unauthorized admin credit

- Self-approval or unauthorized adjustment review

- Insecure SECURITY DEFINER functions

- RLS and grants

- SQL injection

- Input validation

- Session and authentication security



Every successful wallet credit/debit must atomically:



- Lock the affected wallet rows

- Validate authorization and available funds

- Update the balance

- Insert the transaction record

- Insert immutable ledger entries

- Insert the notification

- Record the admin audit event if applicable



If any part fails, the complete operation must roll back.



Review the existing SECURITY DEFINER RPCs individually. Do not blindly disable working functions; fix authorization, search_path, grants, and unsafe logic as required.



7. ADMIN PANEL COMPLETE REPAIR



Implement and verify:



- Dashboard and wallet statistics

- User management

- User search

- User account status and suspension

- User wallet overview

- Admin wallet credit

- Transaction history and review

- Payment order management

- Adjustment request review

- Notifications and announcements

- Support ticket replies

- Admin role management

- Admin audit logs

- App settings

- Demo/live payment status



Every admin action must be checked server-side and recorded in audit logs.



Support/admin roles must not receive super-admin permissions.



8. SUPABASE AUTH AND SECURITY SETTINGS



Inspect the correct project and check:



- RLS on all app tables

- Anonymous access restrictions

- Authenticated user permissions

- Admin and super-admin role checks

- Leaked password protection

- Email verification

- Password recovery

- Redirect URLs

- Storage policies

- Private avatar bucket

- Database functions and execution grants

- Realtime configuration

- Indexes and query performance



Enable settings that can be safely applied. For dashboard-only settings or missing credentials, provide the exact required steps and ask me to complete them securely.



9. PAYMENT SYSTEM



Keep demo mode enabled until a real payment provider is properly configured and tested.



Do not fake successful real-money payments.



Prepare secure architecture for:



- UPI Add Money

- Bank Transfer

- Payment provider orders

- Verified server-side webhook

- Signature validation

- Duplicate webhook protection

- Payment reconciliation

- Failed payments

- Refund handling



Never credit wallet money based only on a frontend success response.



Do not enable live payments without valid provider credentials and successful end-to-end verification.



10. COMPLETE TESTING



Run every available test.



Required:



- TypeScript check

- Lint

- Production build

- Existing unit tests

- Database migration validation

- Signup/login tests

- RLS and authorization tests

- Admin permission tests

- Wallet credit tests

- Wallet transfer tests

- Duplicate request tests

- Ledger consistency tests

- Transaction history tests

- Notification tests

- QR tests

- Payment order tests

- Mobile UI tests

- Browser end-to-end tests



Test that:



- A normal user cannot call admin credit successfully.

- Admin can credit a selected active user's wallet.

- Custom sender name appears correctly in the user's transaction history.

- The same idempotency key cannot credit twice.

- Balance, transaction, ledger, notification, and audit records remain consistent.

- Suspended users cannot perform unauthorized wallet operations.

- One user's private data cannot be accessed by another user.

- Existing balances and history are preserved.



Never claim a test passed unless it was actually run.



11. PERFORMANCE AND FINAL REVIEW



Optimize:



- Database indexes

- Repeated network calls

- Supabase query patterns

- Realtime subscriptions

- Rendering

- Bundle size

- Mobile loading speed



Inspect the complete project again after fixes.



12. FINAL DELIVERY REQUIREMENTS



Do not stop at a list of recommendations.



Actually implement all safe code changes, frontend fixes, backend integration, and database migrations that are possible.



At the end, provide a concise but complete report:



- What was fixed

- What new features were implemented

- What SQL/migrations were applied

- Which Supabase project was used

- Which security checks passed

- Which tests were actually run

- Any remaining issues

- Any dashboard settings or credentials I must provide

- Whether production deployment is safe

- Whether real payments are still disabled



If a required permission, credential, project connection, or external service is missing, identify it clearly and ask me through Lovable's secure authorization flow.



Goal: Make Mini Wallet a fully working, secure, professionally finished wallet application with a complete admin panel, real Supabase integration, and reliable wallet credit/transfer functionality.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/aef955ba-bd67-45dd-ac44-a4bb74c044dc).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
