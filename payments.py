import json
import os
import urllib.request
from decimal import Decimal
from datetime import datetime
from flask import current_app
from database import db, Customer, Order


class Payment(db.Model):
    id = db.Column(db.String(40), primary_key=True)
    payload = db.Column(db.JSON, nullable=False)
    customer_id = db.Column(db.Integer, nullable=False)
    order_id = db.Column(db.Integer, unique=True)
    created = db.Column(db.DateTime, default=datetime.utcnow)


def load_credentials():
    from pathlib import Path
    import subprocess
    path = Path(os.getenv("LOCALAPPDATA", ".")) / "FreshBasket-Cashfree.xml"
    if os.name != "nt" or not path.is_file():
        return
    stamp = path.stat().st_mtime_ns
    if getattr(load_credentials, "stamp", None) == stamp:
        return
    cmd = """$c=Import-Clixml -LiteralPath (Join-Path $env:LOCALAPPDATA 'FreshBasket-Cashfree.xml')
    @($c.UserName,$c.GetNetworkCredential().Password) | ConvertTo-Json -Compress"""
    try:
        raw = subprocess.check_output(["powershell.exe","-NoProfile","-Command",cmd],
            timeout=10, creationflags=subprocess.CREATE_NO_WINDOW)
        ident, secret = json.loads(raw)
        if ident and secret:
            os.environ.update(CASHFREE_APP_ID=ident,CASHFREE_SECRET_KEY=secret)
            load_credentials.stamp = stamp
    except (OSError, ValueError, subprocess.SubprocessError):
        return


def online_ready():
    if current_app.config.get("PUBLIC_SHOP") and not current_app.testing:
        load_credentials()
    return bool(current_app.config.get("PUBLIC_SHOP") and os.getenv("CASHFREE_APP_ID")
                and os.getenv("CASHFREE_SECRET_KEY"))


def gateway(path, body=None):
    headers = {"x-client-id": os.environ["CASHFREE_APP_ID"],
               "x-client-secret": os.environ["CASHFREE_SECRET_KEY"],
               "x-api-version": "2025-01-01", "Content-Type": "application/json"}
    req = urllib.request.Request("https://api.cashfree.com/pg/orders" + path,
                                 json.dumps(body).encode() if body else None, headers)
    with urllib.request.urlopen(req, timeout=12) as response:
        return json.load(response)


def verify_payment(payment):
    if payment.order_id:
        return db.session.get(Order, payment.order_id)
    if not online_ready():
        return None
    try:
        result = gateway("/" + payment.id)
        if (result.get("order_status") != "PAID" or result.get("order_id") != payment.id
                or result.get("order_currency") != "INR"
                or Decimal(str(result["order_amount"])) != Decimal(str(payment.payload["total_amount"]))):
            return None
    except (OSError, ValueError, KeyError, ArithmeticError):
        return None
    order = Order(**payment.payload)
    db.session.add(order)
    db.session.flush()
    changed = Payment.query.filter_by(id=payment.id, order_id=None).update(
        {"order_id": order.id}, synchronize_session=False)
    if not changed:
        db.session.rollback()
        return db.session.get(Order, payment.order_id)
    Customer.query.filter_by(id=payment.customer_id).update(
        {"wallet_points": Customer.wallet_points + order.reward_points_earned})
    db.session.commit()
    return order
