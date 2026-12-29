import os
import secrets
import threading
import time
from datetime import datetime, timedelta
from flask import request, jsonify
from app import app
from payments import Payment, online_ready, verify_payment

app.config.update(PUBLIC_SHOP=True, SECRET_KEY=os.environ.get("SECRET_KEY") or secrets.token_hex(32),
                  SESSION_COOKIE_NAME="fbshop", SESSION_COOKIE_SECURE=True,
                  SESSION_COOKIE_SAMESITE="Lax")
routes = {"/", "/script.js", "/style.css", "/winter-3d-background.svg",
          "/fresh-vegetable-catalog.png", "/market-vegetable-catalog.png",
          "/vegetables", "/customer/signup", "/customer/login", "/customer/logout",
          "/customer/me", "/orders", "/coupons/validate", "/payments/config",
          "/delivery-location", "/delivery/eta"}


@app.before_request
def shop_access():
    if (request.path not in routes and request.endpoint not in
            {"confirm_payment", "track_order"} and not request.path.startswith(
                ("/vegetable-images/", "/locations/"))):
        return jsonify(error="Unavailable"), 404
    if request.method == "POST" and (not request.is_json and request.path != "/customer/logout"):
        return jsonify(error="JSON required"), 415
    if request.headers.get("Sec-Fetch-Site") == "cross-site" and request.method == "POST":
        return jsonify(error="Invalid origin"), 403


@app.after_request
def compress(response):
    import gzip
    if request.path in ("/script.js", "/style.css", "/", "/vegetables") and response.status_code == 200:
        response.vary.add("Accept-Encoding")
        if "gzip" in request.accept_encodings:
            response.direct_passthrough = False
            response.set_data(gzip.compress(response.get_data()))
            response.headers["Content-Encoding"] = "gzip"
            response.headers.pop("ETag",None)
    return response


def reconcile():
    while True:
        time.sleep(90)
        with app.app_context():
            if online_ready():
                pending = Payment.query.filter(Payment.order_id.is_(None),
                    Payment.created > datetime.utcnow()-timedelta(days=1)).all()
                for payment in pending:
                    try:
                        verify_payment(payment)
                    except Exception:
                        from database import db
                        db.session.rollback()
                        app.logger.exception("Payment reconciliation failed")


if __name__ == "__main__":
    threading.Thread(target=reconcile, daemon=True).start()
    app.run(host="127.0.0.1", port=5081, debug=False)
