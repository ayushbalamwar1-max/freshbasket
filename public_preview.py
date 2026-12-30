import os
import secrets
import threading
import time
from datetime import datetime, timedelta
from flask import request, jsonify, session
from app import app, save_catalog_price
from database import Vegetable, Admin, db
from flask import render_template_string
from payments import Payment, online_ready, verify_payment

app.config.update(PUBLIC_SHOP=True, SECRET_KEY=os.environ.get("SECRET_KEY") or secrets.token_hex(32),
                  SESSION_COOKIE_NAME="fbshop", SESSION_COOKIE_SECURE=True,
                  SESSION_COOKIE_SAMESITE="Lax")
routes = {"/robots.txt", "/sitemap.xml", "/manifest.webmanifest", "/service-worker.js", "/app-icon.svg", "/app-icon-192.png", "/app-icon-512.png", "/search.js", "/manage-prices", "/", "/script.js", "/style.css", "/winter-3d-background.svg",
          "/fresh-vegetable-catalog.png", "/market-vegetable-catalog.png",
          "/vegetables", "/customer/signup", "/customer/login", "/customer/logout",
          "/customer/me", "/orders", "/coupons/validate", "/payments/config",
          "/delivery-location", "/delivery/eta"}


admin_pages = {"/admin", "/admin.css", "/admin.js", "/admin/session"}
admin_actions = {
    "admin_change_password", "admin_logout", "admin_analytics", "admin_coupons",
    "get_customers", "update_customer", "get_orders", "update_order", "manage_coupon",
    "add_vegetable", "edit_vegetable", "delete_vegetable", "update_price",
}
login_attempts = {}
login_lock = threading.Lock()


def login_allowed():
    # Bound failed sign-ins per client, including concurrent requests.
    client = request.access_route[-1] if request.access_route else request.remote_addr
    now = time.monotonic()
    with login_lock:
        for ip, (_, end) in list(login_attempts.items()):
            if end <= now:
                del login_attempts[ip]
        attempts, end = login_attempts.get(client, (0, now + 300))
        if attempts >= 10:
            return False
        login_attempts[client] = (attempts + 1, end)
        return True


@app.before_request
def shop_access():
    if request.path in admin_pages:
        return
    if request.endpoint in admin_actions or request.endpoint == "admin_login":
        if request.method in {"POST", "PUT", "DELETE"}:
            if request.headers.get("X-FreshBasket-Admin") != "1" or request.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin":
                return jsonify(error="Open the dashboard on this store"), 403
            if request.method != "DELETE" and request.endpoint != "admin_logout" and not request.is_json:
                return jsonify(error="JSON required"), 415
        if request.endpoint == "admin_login":
            if not login_allowed():
                return jsonify(error="Too many sign-ins. Try again in five minutes."), 429
            return
        if not session.get("admin_id") or not db.session.get(Admin, session["admin_id"]):
            return jsonify(error="Unauthorized"), 401
        return
    if (request.path not in routes and request.endpoint not in
            {"confirm_payment", "track_order"} and not request.path.startswith(
                ("/vegetable-images/", "/locations/"))):
        return jsonify(error="Unavailable"), 404
    if request.method == "POST" and (not request.is_json and request.path != "/customer/logout"):
        return jsonify(error="JSON required"), 415
    if request.headers.get("Sec-Fetch-Site") == "cross-site" and request.method == "POST":
        return jsonify(error="Invalid origin"), 403


@app.route("/manage-prices", methods=["GET", "POST"])
def manage_prices():
    key = os.getenv("PRICE_ADMIN_KEY", "")
    if len(key) < 32:
        return jsonify(error="Price management is disabled"), 404
    if request.method == "POST":
        supplied = request.headers.get("X-Price-Key", "")
        if not secrets.compare_digest(supplied.encode(), key.encode()):
            return jsonify(error="Invalid price management key"), 403
        data = request.get_json(silent=True)
        if not isinstance(data, dict) or type(data.get("id")) is not int:
            return jsonify(error="Choose a product"), 400
        price = data.get("price")
        if type(price) not in (int, float) or not 0 < price <= 100000 or round(price, 2) != price:
            return jsonify(error="Enter a valid price per kg"), 400
        product = db.session.get(Vegetable, data["id"])
        if not product:
            return jsonify(error="Unknown product"), 404
        save_catalog_price(product, price)
        db.session.commit()
        return jsonify(price=product.price, name=product.name)
    return render_template_string("""<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Manage prices | FreshBasket</title>
<style>body{background:#eef6f3;color:#153932;font:16px system-ui;margin:6vh auto;max-width:430px;padding:20px}
form{background:white;padding:24px;border-radius:18px}input,select,button{display:block;box-sizing:border-box;width:100%;font:inherit;padding:12px;border:1px solid #bbd2cc;border-radius:8px;margin:6px 0 18px}button{background:#126249;color:white;cursor:pointer}a{color:#126249}</style>
<a href="/">FreshBasket</a><h1>Manage prices</h1>
<form id="editor" method="post">
<label>Product<select id="product">{% for item in items %}<option value="{{item.id}}" data-rate="{{item.price}}">{{item.name}}</option>{% endfor %}</select></label>
<label>Price per kg (INR)<input id="rate" type="number" min="0.01" max="100000" step="0.01" required></label>
<label>Price management key<input id="key" type="password" autocomplete="off" required></label>
<button>Save price</button><output role="status" id="result"></output></form>
<script>
const el = id => document.getElementById(id);
const select = el("product");
select.onchange = () => {el("rate").value=select.selectedOptions[0].dataset.rate};
if(select.options.length) select.onchange();
el("editor").onsubmit=async e=>{
 e.preventDefault();
 const button=e.target.querySelector("button");
 button.disabled=true;
 try {
  const r=await fetch("/manage-prices",{method:"POST",headers:{"Content-Type":"application/json","X-Price-Key":el("key").value},
   body:JSON.stringify({id:Number(select.value),price:Number(el("rate").value)})});
  const data=await r.json();
  if(!r.ok) throw Error(data.error);
  location.reload();
 } catch(err){el("result").textContent=err.message; button.disabled=false;}
};
</script>""", items=Vegetable.query.order_by(Vegetable.name).all()), 200, {"Cache-Control":"no-store"}


@app.after_request
def compress(response):
    if request.path.startswith("/admin"):
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["X-Frame-Options"] = "DENY"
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
