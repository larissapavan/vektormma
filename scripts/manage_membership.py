"""Inspect accounts and manage manual Premium access from an authorized deployment shell."""

import argparse
import getpass

from backend.app.services.membership import database, has_premium


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("list", "grant", "revoke", "audit"))
    parser.add_argument("email", nargs="?")
    args = parser.parse_args()
    if args.action != "list" and not args.email:
        parser.error("email is required for this action")
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        if args.action == "list":
            for account in db.execute("SELECT * FROM members ORDER BY email"):
                print(account["email"], account["subscription_status"] or "—",
                      "manual" if account["manual"] else "—", "premium" if has_premium(account) else "free")
            return
        accounts = db.execute("SELECT * FROM members WHERE email = ? COLLATE NOCASE", (args.email,)).fetchall()
        if len(accounts) != 1:
            parser.error("expected one confirmed account with that email; the member must sign in first")
        account = accounts[0]
        if args.action == "audit":
            rows = db.execute("SELECT created_at, actor, action FROM membership_audit WHERE member_id = ? ORDER BY id", (account["id"],))
            for row in rows:
                print(*row)
            return
        db.execute("UPDATE members SET manual = ? WHERE id = ?", (int(args.action == "grant"), account["id"]))
        db.execute("INSERT INTO membership_audit (member_id, actor, action) VALUES (?, ?, ?)",
                   (account["id"], getpass.getuser(), args.action))
        print(f"{args.action}: {account['email']}")


if __name__ == "__main__":
    main()
