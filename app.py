import os
import re
import json
import urllib.parse
import urllib.request
import math
import getpass
import uuid
from payments import Payment, gateway, online_ready, verify_payment
from datetime import datetime, timedelta

from flask import Flask, request, jsonify, session, send_from_directory

from werkzeug.security import generate_password_hash, check_password_hash
from sqlalchemy import text, func

from database import db, Admin, Vegetable, Customer, Order, Review, Coupon
from config import Config

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Restore product images bundled for GitHub browser upload.
from zipfile import ZipFile
with ZipFile(os.path.join(BASE_DIR, "vegetable-images.zip")) as archive:
    for member in archive.namelist():
        if re.fullmatch(r"vegetable-images/[A-Za-z0-9_.-]+[.](jpg|png|svg|webp|jpeg)", member):
            archive.extract(member, BASE_DIR)
        else:
            raise ValueError("Unexpected product image path")

app = Flask(__name__, static_folder=None)

app.config.from_object(Config)

app.config["MAX_CONTENT_LENGTH"] = 65536

db.init_app(app)


@app.cli.command("create-admin")
def create_admin_command():
    """Create an administrator account for the FreshBasket dashboard."""
    username = input("Admin username: ").strip()
    password = getpass.getpass("Admin password: ")
    confirm = getpass.getpass("Confirm password: ")
    if not username or len(password) < 10 or password != confirm:
        print("Use a username, matching passwords, and at least 10 password characters.")
        return
    if Admin.query.filter_by(username=username).first():
        print("That admin username already exists.")
        return
    db.session.add(Admin(username=username, password=generate_password_hash(password)))
    db.session.commit()
    print("Admin account created. Open /admin to sign in.")

INDIA_PINCODE_PATH = os.path.join(BASE_DIR, "india-postal-pincode.json")
if os.path.exists(INDIA_PINCODE_PATH):
    with open(INDIA_PINCODE_PATH, "r", encoding="utf-8") as pincode_file:
        INDIA_PINCODE_DATA = json.load(pincode_file)
else:
    INDIA_PINCODE_DATA = {}


class PackPrice(db.Model):
    vegetable_id = db.Column(db.Integer, db.ForeignKey("vegetable.id"), primary_key=True)
    grams = db.Column(db.Integer, primary_key=True)
    paise = db.Column(db.Integer, nullable=False)


def apply_pack_prices(product, prices):
    if not isinstance(prices, dict):
        return False
    for weight, amount in prices.items():
        if weight not in ("250", "500", "1000", "2000"):
            return False
        if amount is not None and (type(amount) not in (int, float) or
                not 0.01 <= amount <= 100000 or round(amount, 2) != amount):
            return False
    if prices:
        db.session.flush()
    for weight, amount in prices.items():
        row = db.session.get(PackPrice, (product.id, int(weight)))
        if amount is None:
            if row:
                db.session.delete(row)
        else:
            if not row:
                row = PackPrice(vegetable_id=product.id, grams=int(weight))
                db.session.add(row)
            row.paise = round(amount * 100)
    return True


# Create Database Tables
with app.app_context():

    db.create_all()

    configured_admin_username = os.getenv("ADMIN_USERNAME", "").strip()
    configured_admin_password = os.getenv("ADMIN_PASSWORD", "")
    if configured_admin_username and configured_admin_password and not Admin.query.first():
        db.session.add(Admin(username=configured_admin_username, password=generate_password_hash(configured_admin_password)))
        db.session.commit()

    if db.engine.dialect.name == "sqlite":
        order_columns = {
            column["name"]
            for column in db.session.execute(text("PRAGMA table_info('order')")).mappings()
        }
        customer_columns = {
            column["name"]
            for column in db.session.execute(text("PRAGMA table_info('customer')")).mappings()
        }
        migrations = {
            "delivery_type": "ALTER TABLE 'order' ADD COLUMN delivery_type VARCHAR(20) DEFAULT 'standard'",
            "delivery_fee": "ALTER TABLE 'order' ADD COLUMN delivery_fee FLOAT DEFAULT 0",
            "estimated_delivery": "ALTER TABLE 'order' ADD COLUMN estimated_delivery VARCHAR(50)",
            "payment_method": "ALTER TABLE 'order' ADD COLUMN payment_method VARCHAR(20) DEFAULT 'cod'",
            "coupon_code": "ALTER TABLE 'order' ADD COLUMN coupon_code VARCHAR(32)",
            "discount_amount": "ALTER TABLE 'order' ADD COLUMN discount_amount FLOAT DEFAULT 0",
            "delivery_slot": "ALTER TABLE 'order' ADD COLUMN delivery_slot VARCHAR(32) DEFAULT 'asap'",
            "reward_points_earned": "ALTER TABLE 'order' ADD COLUMN reward_points_earned INTEGER DEFAULT 0",
            "items": "ALTER TABLE 'order' ADD COLUMN items TEXT",
            "delivery_partner": "ALTER TABLE 'order' ADD COLUMN delivery_partner VARCHAR(120) DEFAULT ''",
            "created_at": "ALTER TABLE 'order' ADD COLUMN created_at DATETIME",
        }
        for column_name, statement in migrations.items():
            if column_name not in order_columns:
                db.session.execute(text(statement))
        if "created_at" not in order_columns:
            db.session.execute(text("UPDATE 'order' SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL"))
        if "wallet_points" not in customer_columns:
            db.session.execute(text("ALTER TABLE customer ADD COLUMN wallet_points INTEGER DEFAULT 0 NOT NULL"))
        db.session.commit()

    seed_vegetables = [
        ("Tomatoes","other",50),("Spinach","leafy",200),("Potatoes","root",40),("Carrots","root",45),
        ("Broccoli","other",60),("Cabbage","leafy",25),("Onions","root",100),("Capsicum","other",55),
        ("Green Beans","other",70),("Peas","other",65),("Cauliflower","other",50),("Garlic","root",90),
        ("Ginger","root",85),("Turnip","root",40),("Radish","root",35),("Beetroot","root",50),
        ("Sweet Potato","root",55),("Pumpkin","other",45),("Bottle Gourd","other",40),("Bitter Gourd","other",45),
        ("Cucumber","other",35),("Eggplant","other",50),("Zucchini","other",75),("Yellow Squash","other",70),
        ("Celery","leafy",80),("Lettuce","leafy",45),("Kale","leafy",85),("Swiss Chard","leafy",90),
        ("Mustard Greens","leafy",55),("Fenugreek","leafy",40),("Mint","leafy",30),("Coriander","leafy",25),
        ("Parsley","leafy",35),("Dill","leafy",45),("Basil","leafy",50),("Spring Onion","leafy",40),
        ("Leek","root",65),("Asparagus","other",120),("Artichoke","other",150),("Okra","other",55),
        ("Sweet Corn","other",60),("Mushroom","other",100),("Red Cabbage","leafy",45),("Brussels Sprouts","other",95),
        ("Arugula","leafy",85),("Bok Choy","leafy",65),("Napa Cabbage","leafy",55),("Endive","leafy",75),
        ("Fennel","root",70),("Collard Greens","leafy",60),("Watercress","leafy",80),("Romaine Lettuce","leafy",50),
        ("Iceberg Lettuce","leafy",45),("Chinese Cabbage","leafy",55),("Broccolini","other",110),("Chayote","other",65),
        ("Drumstick","other",70),("Yam","root",55),("Taro","root",60),("Cassava","root",50),
        ("Jicama","root",85),("Rutabaga","root",65),("Parsnip","root",75),("Kohlrabi","root",80),
        ("Daikon Radish","root",45),("Green Radish","root",50),("Red Onion","root",40),("Shallot","root",95),
        ("Leek Green","leafy",65),("Scallion","leafy",35),("Chives","leafy",55),("Garlic Scapes","leafy",90),
        ("Green Pepper","other",55),("Red Pepper","other",65),("Yellow Pepper","other",65),("Jalapeno","other",70),
        ("Poblano Pepper","other",85),("Habanero","other",110),("Banana Pepper","other",75),("Cherry Tomato","other",85),
        ("Heirloom Tomato","other",95),("Roma Tomato","other",60),("Serrano Pepper","other",90),("Thai Chili","other",100),
        ("Long Bean","other",65),("Snow Peas","other",90),("Sugar Snap Peas","other",95),("Edamame","other",110),
        ("Fava Beans","other",105),("Lima Beans","other",100),("Kidney Beans","other",95),("Black Beans","other",90),
        ("Green Soybeans","other",115),("Lotus Root","root",130),("Seaweed","leafy",140),("Sea Kale","leafy",125),
        ("Horse Radish","root",75),("Celeriac","root",70),("Amaranth Greens","leafy",60),
        ("Beet Greens","leafy",55),
    ]
    for name, category, price in seed_vegetables:
        if not Vegetable.query.filter_by(name=name).first():
            db.session.add(Vegetable(name=name, category=category, price=price,
                                     stock=50, description="Fresh " + name.lower()))

    chart_vegetables = [
        ("Green Chili","other",50),("Lady Finger","other",50),("Cluster Beans","other",60),
        ("Ya","other",50),
        ("Bottle Gourd","other",30),("Bitter Gourd","other",45),("Ridge Gourd","other",40),
        ("Snake Gourd","other",35),("Pointed Gourd","other",35),("Tinda","other",40),
        ("Brinjal","other",40),("Colocasia","root",50),("Raw Banana","other",40),
        ("Raw Papaya","other",35),("Jackfruit","other",60),("French Beans","other",60),
    ]
    additional_vegetables = [
        ("Acorn Squash","other",85), ("Adzuki Beans","other",120), ("Aji Pepper","other",95),
        ("Aubergine","other",55), ("Baby Corn","other",75), ("Baby Spinach","leafy",65),
        ("Baladi Cabbage","leafy",45), ("Bamboo Shoots","other",130), ("Batavia Lettuce","leafy",70),
        ("Beefsteak Tomato","other",85), ("Belgian Endive","leafy",95), ("Black Radish","root",55),
        ("Black Salsify","root",110), ("Blue Potato","root",90), ("Borlotti Beans","other",115),
        ("Broad Beans","other",105), ("Butter Lettuce","leafy",85), ("Buttercup Squash","other",80),
        ("Butternut Squash","other",75), ("Cardoon","leafy",140), ("Carnival Squash","other",95),
        ("Celery Root","root",80), ("Chard","leafy",65), ("Cherokee Tomato","other",100),
        ("Chicory","leafy",75), ("Chinese Long Bean","other",85), ("Chinese Mustard","leafy",60),
        ("Cloud Ear Mushroom","other",160), ("Collard Greens Red","leafy",75), ("Cowpea","other",95),
        ("Crowder Peas","other",100), ("Crown Daisy","leafy",70), ("Cubanella Pepper","other",90),
        ("Dandelion Greens","leafy",85), ("Dragon Fruit","other",180), ("Enoki Mushroom","other",150),
        ("Escarole","leafy",80), ("Fiddlehead Fern","leafy",170), ("Flat Beans","other",90),
        ("Gai Lan","leafy",85), ("Garbanzo Beans","other",110), ("Globe Artichoke","other",155),
        ("Golden Beet","root",85), ("Green Bell Pepper","other",60), ("Green Cabbage","leafy",35),
        ("Green Garlic","leafy",75), ("Green Papaya","other",55), ("Green Tomatoes","other",50),
        ("Hen of the Woods","other",220), ("Horse Gram","other",125), ("Hungarian Wax Pepper","other",95),
        ("Indian Cucumber","other",70), ("Italian Eggplant","other",65), ("Italian Parsley","leafy",45),
        ("Ivory Carrot","root",70), ("Japanese Eggplant","other",75), ("Japanese Pumpkin","other",95),
        ("Jerusalem Artichoke","root",140), ("Jumbo Onion","root",45), ("Kabocha Squash","other",90),
        ("Kai Lan","leafy",85), ("Komatsuna","leafy",65), ("Kurrat","leafy",80),
        ("Lacinato Kale","leafy",95), ("Leeks","leafy",75), ("Little Gem Lettuce","leafy",85),
        ("Malabar Spinach","leafy",90), ("Mache","leafy",120), ("Mini Cucumber","other",65),
        ("Mizuna","leafy",75), ("Mung Beans","other",115), ("Nasturtium Leaves","leafy",130),
        ("New Potato","root",55), ("Nopales","other",150), ("Okra Red","other",75),
        ("Oyster Mushroom","other",180), ("Pak Choi","leafy",70), ("Pattypan Squash","other",95),
        ("Pea Shoots","leafy",140), ("Peruvian Pepper","other",115), ("Pink Radish","root",50),
        ("Purple Asparagus","other",200), ("Purple Broccoli","other",130), ("Purple Cauliflower","other",140),
        ("Purple Carrot","root",85), ("Purple Kohlrabi","root",95), ("Romanesco","other",150),
        ("Runner Beans","other",100), ("Samphire","leafy",190), ("Shiitake Mushroom","other",185),
        ("Snake Beans","other",90), ("Sugar Beet","root",65), ("Tatsoi","leafy",80),
        ("Tomatillo","other",110), ("Treviso Radicchio","leafy",100), ("Turmeric Root","root",160),
        ("Tuscan Kale","leafy",90), ("Water Spinach","leafy",85), ("Wax Beans","other",95),
        ("Yardlong Beans","other",95),
    ]
    requested_vegetables = [
        ("Tomato","other",50), ("Potato","root",40), ("Onion","root",100), ("Brinjal","other",40),
        ("Cauliflower","other",50), ("Cabbage","leafy",25), ("Carrot","root",45), ("Radish","root",35),
        ("Cucumber","other",35), ("Spinach","leafy",200), ("Green Chilli","other",50), ("Capsicum","other",55),
        ("Lady Finger","other",50), ("Bitter Gourd","other",45), ("Bottle Gourd","other",30),
        ("Ridge Gourd","other",40), ("Pumpkin","other",45), ("Sweet Potato","root",55), ("Garlic","root",90),
        ("Ginger","root",85), ("Peas","other",65), ("Beans","other",70), ("Beetroot","root",50),
        ("Turnip","root",40), ("Broccoli","other",60), ("Mushroom","other",100), ("Drumstick","other",70),
        ("Coriander","leafy",25), ("Fenugreek Leaves","leafy",40), ("Spring Onion","leafy",40),
        ("Raw Banana","other",40), ("Tinda","other",40), ("Pointed Gourd","other",35),
        ("Snake Gourd","other",35), ("Cluster Beans","other",60), ("Yam","root",55),
        ("Jackfruit","other",60), ("Colocasia","root",50), ("Corn","other",60), ("Green Papaya","other",35),
        ("Ash Gourd","other",45), ("Ivy Gourd","other",45), ("Kohlrabi","root",80), ("Lettuce","leafy",45),
        ("Celery","leafy",80), ("Parsley","leafy",35), ("Zucchini","other",75),
        ("Red Cabbage","leafy",45), ("Yellow Pumpkin","other",45), ("Mustard Greens","leafy",55),
        ("Mint","leafy",35), ("Amla","other",70), ("Red Capsicum","other",65),
        ("Yellow Capsicum","other",65), ("Dill","leafy",45),
    ]
    for name, category, price in chart_vegetables:
        if not Vegetable.query.filter_by(name=name).first():
            db.session.add(Vegetable(name=name, category=category, price=price,
                                     stock=50, description="Fresh " + name.lower()))
    for name, category, price in additional_vegetables:
        if not Vegetable.query.filter_by(name=name).first():
            db.session.add(Vegetable(name=name, category=category, price=price,
                                     stock=50, description="Fresh " + name.lower()))
    for name, category, price in requested_vegetables:
        if not Vegetable.query.filter_by(name=name).first():
            db.session.add(Vegetable(name=name, category=category, price=price,
                                     stock=50, description="Fresh " + name.lower()))

    db.session.commit()


@app.route("/")
def index():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/<path:filename>")
def frontend_files(filename):
    if filename in {"app-icon-192.png", "app-icon-512.png", "app-icon.svg", "manifest.webmanifest", "service-worker.js", "search.js", "admin.html", "admin.js", "admin.css", "winter-3d-background.svg", "style.css", "script.js", "fresh-vegetable-catalog.png", "market-vegetable-catalog.png", "robots.txt", "sitemap.xml"} or filename.startswith("vegetable-images/"):
        return send_from_directory(BASE_DIR, filename)
    return ("Not Found", 404)


# Admin Authentication
def admin_required():

    return session.get("admin_id") is not None


# -------------------------------
# ADMIN LOGIN
# -------------------------------

@app.route("/admin/login", methods=["POST"])
def admin_login():

    data = request.get_json(silent=True) or {}

    admin = Admin.query.filter_by(username=str(data.get("username", "")).strip()).first()

    if not Admin.query.first():
        return jsonify({"message": "Admin account is not configured. Set ADMIN_USERNAME and ADMIN_PASSWORD on the server, then restart it."}), 503

    if admin and check_password_hash(
        admin.password,
        str(data.get("password", ""))
    ):

        session["admin_id"] = admin.id

        return jsonify({
            "message": "Admin Login Successful"
        })

    return jsonify({
        "message": "Invalid Username or Password"
    }), 401


@app.route("/admin")
def admin_dashboard_page():
    return send_from_directory(BASE_DIR, "admin.html")


@app.route("/admin/session", methods=["GET"])
def admin_session_status():
    admin = db.session.get(Admin, session.get("admin_id")) if session.get("admin_id") else None
    return jsonify({"authenticated": bool(admin), "username": admin.username if admin else None})


@app.route("/admin/change-password", methods=["POST"])
def admin_change_password():
    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401
    admin = db.session.get(Admin, session.get("admin_id"))
    data = request.get_json(silent=True) or {}
    current_password = str(data.get("current_password", ""))
    new_password = str(data.get("new_password", ""))
    if not check_password_hash(admin.password, current_password):
        return jsonify({"error": "Current password is incorrect"}), 400
    if len(new_password) < 10:
        return jsonify({"error": "New password must be at least 10 characters"}), 400
    admin.password = generate_password_hash(new_password)
    db.session.commit()
    return jsonify({"message": "Password changed successfully"})


# ADMIN LOGOUT

@app.route("/admin/logout", methods=["POST"])
def admin_logout():

    session.clear()

    return jsonify({
        "message": "Admin Logged Out"
    })


# -------------------------------
# ADD VEGETABLE
# -------------------------------

@app.route("/vegetables", methods=["POST"])
def add_vegetable():

    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401

    data = request.json

    vegetable = Vegetable(
        name=data["name"],
        category=data["category"],
        price=data["price"],
        stock=data["stock"],
        description=data.get("description", "")
    )

    db.session.add(vegetable)
    if not apply_pack_prices(vegetable, data.get("pack_prices", {})):
        return jsonify(error="Invalid Add price"), 400

    db.session.commit()

    return jsonify({
        "message": "Vegetable Added Successfully"
    }), 201


# VIEW VEGETABLES

@app.route("/vegetables", methods=["GET"])
def get_vegetables():

    vegetables = Vegetable.query.all()
    rating_rows = db.session.query(
        Review.vegetable_id,
        func.avg(Review.rating),
        func.count(Review.id),
    ).group_by(Review.vegetable_id).all()
    ratings = {
        vegetable_id: {"rating": round(float(average or 0), 1), "review_count": int(count)}
        for vegetable_id, average, count in rating_rows
    }
    pack_prices = {}
    for row in PackPrice.query.all():
        pack_prices.setdefault(row.vegetable_id, {})[str(row.grams)] = row.paise / 100

    result = []

    for v in vegetables:

        image_slug = re.sub(r"[^a-z0-9]+", "-", v.name.lower()).strip("-")
        jpg_path = os.path.join(BASE_DIR, "vegetable-images", image_slug + ".jpg")
        svg_path = os.path.join(BASE_DIR, "vegetable-images", image_slug + ".svg")
        image_url = None
        if os.path.exists(jpg_path):
            image_url = "/vegetable-images/" + image_slug + ".jpg"
        elif os.path.exists(svg_path):
            with open(svg_path, "r", encoding="utf-8") as svg_file:
                svg_content = svg_file.read()
            is_generated_placeholder = (
                "\n" not in svg_content
                and svg_content.lstrip().startswith("<svg")
                and 'width="320"' in svg_content
                and 'height="240"' in svg_content
            )
            if not is_generated_placeholder:
                image_url = "/vegetable-images/" + image_slug + ".svg"

        result.append({
            "id": v.id,
            "name": v.name,
            "category": v.category,
            "price": v.price,
            "pack_prices": pack_prices.get(v.id, {}),
            "stock": v.stock,
            "description": v.description,
            "image_url": image_url,
            "rating": ratings.get(v.id, {}).get("rating", 0),
            "review_count": ratings.get(v.id, {}).get("review_count", 0),
        })

    response = jsonify(result)
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    return response


@app.route("/storefront/highlights", methods=["GET"])
def storefront_highlights():
    """Return non-sensitive product popularity and recent public reviews."""
    product_by_name = {
        product.name.lower(): product
        for product in Vegetable.query.all()
        if product.name
    }
    sales = {}
    recent_orders = (Order.query
                     .filter(Order.status != "Cancelled")
                     .order_by(Order.created_at.desc())
                     .limit(500)
                     .all())
    for order in recent_orders:
        for line in (order.items or "").split(" | "):
            match = re.fullmatch(r"(.+?)\s+\d+g x (\d+)", line.strip())
            if not match:
                continue
            product = product_by_name.get(match.group(1).lower())
            if product:
                sales[product.id] = sales.get(product.id, 0) + int(match.group(2))

    trending_ids = [product_id for product_id, _ in sorted(
        sales.items(), key=lambda item: (-item[1], item[0])
    )[:8]]
    review_rows = (db.session.query(Review, Customer.name, Vegetable.name)
                   .join(Customer, Customer.id == Review.customer_id)
                   .join(Vegetable, Vegetable.id == Review.vegetable_id)
                   .filter(Review.comment.isnot(None), Review.comment != "")
                   .order_by(Review.created_at.desc())
                   .limit(4)
                   .all())
    reviews = [{
        "customer_name": customer_name or "FreshBasket customer",
        "product_name": product_name,
        "rating": review.rating,
        "comment": review.comment,
    } for review, customer_name, product_name in review_rows]
    return jsonify({"trending_ids": trending_ids, "reviews": reviews})


# VEGETABLE REVIEWS
@app.route("/vegetables/<int:id>/reviews", methods=["GET", "POST"])
def vegetable_reviews(id):
    vegetable = db.session.get(Vegetable, id)
    if not vegetable:
        return jsonify({"error": "Vegetable not found"}), 404

    if request.method == "POST":
        customer_id = session.get("customer_id")
        if not customer_id:
            return jsonify({"error": "Log in to leave a review"}), 401
        data = request.get_json(silent=True) or {}
        try:
            rating = int(data.get("rating", 0))
        except (TypeError, ValueError):
            rating = 0
        comment = str(data.get("comment", "")).strip()[:500]
        if rating < 1 or rating > 5:
            return jsonify({"error": "Choose a rating from 1 to 5 stars"}), 400

        review = Review(
            vegetable_id=id,
            customer_id=customer_id,
            rating=rating,
            comment=comment,
        )
        db.session.add(review)
        db.session.commit()
        return jsonify({"message": "Review added", "id": review.id}), 201

    reviews = Review.query.filter_by(vegetable_id=id).order_by(Review.created_at.desc()).all()
    customer_ids = {review.customer_id for review in reviews}
    customers = {
        customer.id: customer.name
        for customer in Customer.query.filter(Customer.id.in_(customer_ids)).all()
    } if customer_ids else {}
    return jsonify([{
        "id": review.id,
        "rating": review.rating,
        "comment": review.comment,
        "customer_name": customers.get(review.customer_id, "FreshBasket customer"),
        "created_at": review.created_at.isoformat(),
    } for review in reviews])


# EDIT VEGETABLE

VEGETABLE_PRICE_ALIAS_GROUPS = (
    {"tomato", "tomatoes"},
    {"potato", "potatoes"},
    {"onion", "onions"},
    {"carrot", "carrots"},
    {"green chili", "green chilli"},
    {"corn", "sweet corn"},
)


def save_catalog_price(vegetable, price):
    name = vegetable.name.strip().casefold()
    matching_names = next(
        (group for group in VEGETABLE_PRICE_ALIAS_GROUPS if name in group),
        {name},
    )
    for item in Vegetable.query.all():
        if item.name.strip().casefold() in matching_names:
            item.price = price

@app.route("/vegetables/<int:id>", methods=["PUT"])
def edit_vegetable(id):

    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401

    vegetable = db.session.get(Vegetable, id)

    if not vegetable:
        return jsonify({"error": "Product not found"}), 404

    data = request.json

    if not apply_pack_prices(vegetable, data.get("pack_prices", {})):
        return jsonify(error="Invalid Add price"), 400
    vegetable.name = data.get("name", vegetable.name)
    vegetable.category = data.get("category", vegetable.category)
    if "price" in data:
        try:
            price = float(data["price"])
        except (TypeError, ValueError):
            return jsonify({"error": "Enter a valid price"}), 400
        if not math.isfinite(price) or price < 0:
            return jsonify({"error": "Enter a valid price"}), 400
        save_catalog_price(vegetable, price)
    vegetable.stock = data.get("stock", vegetable.stock)
    vegetable.description = data.get(
        "description", vegetable.description
    )

    db.session.commit()

    return jsonify({
        "message": "Vegetable Updated Successfully"
    })


# DELETE VEGETABLE

@app.route("/vegetables/<int:id>", methods=["DELETE"])
def delete_vegetable(id):

    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401

    vegetable = db.session.get(Vegetable, id)

    if not vegetable:
        return jsonify({"error": "Product not found"}), 404

    PackPrice.query.filter_by(vegetable_id=id).delete()
    db.session.delete(vegetable)

    db.session.commit()

    return jsonify({
        "message": "Vegetable Deleted Successfully"
    })


# -------------------------------
# MANAGE CUSTOMERS
# -------------------------------

@app.route("/admin/customers", methods=["GET"])
def get_customers():

    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401

    customers = Customer.query.all()

    result = []

    for c in customers:

        result.append({
            "id": c.id,
            "name": c.name,
            "email": c.email,
            "phone": c.phone,
            "wallet_points": c.wallet_points or 0,
            "active": c.active
        })

    return jsonify(result)


# UPDATE CUSTOMER ACCOUNT

@app.route("/admin/customers/<int:id>", methods=["PUT"])
def update_customer(id):

    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401

    customer = db.session.get(Customer, id)

    if not customer:
        return jsonify({"error": "Customer not found"}), 404

    data = request.json

    customer.name = data.get("name", customer.name)
    customer.phone = data.get("phone", customer.phone)
    customer.active = data.get("active", customer.active)

    db.session.commit()

    return jsonify({
        "message": "Customer Updated Successfully"
    })


# -------------------------------
# MANAGE ORDERS
# -------------------------------

@app.route("/admin/orders", methods=["GET"])
def get_orders():

    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401

    orders = Order.query.all()

    result = []

    for order in orders:

        result.append({
            "id": order.id,
            "customer_id": order.customer_id,
            "total_amount": order.total_amount,
            "status": order.status,
            "delivery_address": order.delivery_address,
            "delivery_type": order.delivery_type,
            "delivery_fee": order.delivery_fee,
            "estimated_delivery": order.estimated_delivery,
            "delivery_slot": order.delivery_slot,
            "delivery_partner": order.delivery_partner or "",
            "items": order.items, "payment_method": order.payment_method,
            "created_at": order.created_at.isoformat() if order.created_at else None
        })

    return jsonify(result)


# UPDATE ORDER STATUS

@app.route("/admin/orders/<int:id>", methods=["PUT"])
def update_order(id):

    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401

    order = db.session.get(Order, id)

    if not order:
        return jsonify({"error": "Order not found"}), 404

    data = request.get_json(silent=True) or {}
    allowed_statuses = {"Pending", "Confirmed", "Packed", "Out for delivery", "Delivered", "Cancelled"}
    if data.get("status") not in allowed_statuses:
        return jsonify({"error": "Choose a valid order status"}), 400
    order.status = data["status"]
    order.delivery_partner = str(data.get("delivery_partner", order.delivery_partner or "")).strip()[:120]

    db.session.commit()

    return jsonify({
        "message": "Order Status Updated"
    })


@app.route("/admin/analytics", methods=["GET"])
def admin_analytics():
    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401
    now = datetime.utcnow()
    orders = Order.query.all()
    sales = sum(float(order.total_amount or 0) for order in orders if order.status != "Cancelled")
    periods = {}
    for key, days in (("daily", 1), ("weekly", 7), ("monthly", 30)):
        recent = [order for order in orders if order.created_at and order.created_at >= now - timedelta(days=days) and order.status != "Cancelled"]
        periods[key] = {"orders": len(recent), "sales": round(sum(float(order.total_amount or 0) for order in recent), 2)}
    daily = []
    for offset in range(6, -1, -1):
        day = (now - timedelta(days=offset)).date()
        day_orders = [order for order in orders if order.created_at and order.created_at.date() == day and order.status != "Cancelled"]
        daily.append({"date": day.isoformat(), "orders": len(day_orders), "sales": round(sum(float(order.total_amount or 0) for order in day_orders), 2)})
    return jsonify({
        "total_sales": round(sales, 2),
        "total_orders": len(orders),
        "customer_count": Customer.query.count(),
        "product_count": Vegetable.query.count(),
        "low_stock_count": Vegetable.query.filter(Vegetable.stock <= 10).count(),
        "periods": periods,
        "daily": daily,
    })


@app.route("/admin/coupons", methods=["GET", "POST"])
def admin_coupons():
    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401
    if request.method == "GET":
        return jsonify([{"id": c.id, "code": c.code, "discount_type": c.discount_type, "discount_value": c.discount_value, "minimum_order": c.minimum_order, "max_discount": c.max_discount, "active": c.active} for c in Coupon.query.order_by(Coupon.id.desc()).all()])
    data = request.get_json(silent=True) or {}
    code = str(data.get("code", "")).strip().upper()
    discount_type = str(data.get("discount_type", "percent"))
    try:
        value = float(data.get("discount_value", 0))
        minimum = float(data.get("minimum_order", 0))
        maximum = float(data.get("max_discount", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Discount and minimum order must be numbers"}), 400
    if not code or len(code) > 32 or discount_type not in {"percent", "fixed"} or value <= 0 or (discount_type == "percent" and value > 100) or minimum < 0 or maximum < 0:
        return jsonify({"error": "Enter a valid code and discount"}), 400
    if Coupon.query.filter_by(code=code).first():
        return jsonify({"error": "Coupon code already exists"}), 409
    coupon = Coupon(code=code, discount_type=discount_type, discount_value=value, minimum_order=minimum, max_discount=maximum, active=True)
    db.session.add(coupon)
    db.session.commit()
    return jsonify({"id": coupon.id, "message": "Coupon created"}), 201


@app.route("/admin/coupons/<int:coupon_id>", methods=["PUT", "DELETE"])
def manage_coupon(coupon_id):
    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401
    coupon = db.session.get(Coupon, coupon_id)
    if not coupon:
        return jsonify({"error": "Coupon not found"}), 404
    if request.method == "DELETE":
        db.session.delete(coupon)
        db.session.commit()
        return jsonify({"message": "Coupon deleted"})
    data = request.get_json(silent=True) or {}
    coupon.active = bool(data.get("active", coupon.active))
    db.session.commit()
    return jsonify({"message": "Coupon updated"})


# -------------------------------
# DELIVERY TRACKING
# -------------------------------

@app.route("/track-order/<int:id>", methods=["GET"])
def track_order(id):

    order = db.session.get(Order, id)

    if not order or not session.get("customer_id") or order.customer_id != session["customer_id"]:
        return jsonify({
            "error": "Order Not Found"
        }), 404

    return jsonify({
        "order_id": order.id,
        "status": order.status,
        "delivery_address": order.delivery_address,
        "delivery_type": order.delivery_type,
        "delivery_fee": order.delivery_fee,
        "estimated_delivery": order.estimated_delivery,
        "delivery_slot": order.delivery_slot
    })


# -------------------------------
# UPDATE PRODUCT PRICE
# -------------------------------

@app.route("/admin/update-price/<int:id>", methods=["PUT"])
def update_price(id):

    if not admin_required():
        return jsonify({"error": "Unauthorized"}), 401

    vegetable = db.session.get(Vegetable, id)

    if not vegetable:
        return jsonify({"error": "Product not found"}), 404

    data = request.json

    try:
        price = float(data["price"])
    except (KeyError, TypeError, ValueError):
        return jsonify({"error": "Enter a valid price"}), 400

    if not math.isfinite(price) or price < 0:
        return jsonify({"error": "Invalid price"}), 400

    save_catalog_price(vegetable, price)

    db.session.commit()

    return jsonify({
        "message": "Price Updated Successfully",
        "new_price": vegetable.price
    })


# -------------------------------
# CUSTOMER ACCOUNT API
# -------------------------------

@app.route("/customer/signup", methods=["POST"])
def customer_signup():
    data = request.get_json(silent=True) or {}

    if not data.get("name") or not data.get("email") or not data.get("password"):
        return jsonify({"error": "Name, email and password are required"}), 400

    if Customer.query.filter_by(email=data["email"].lower()).first():
        return jsonify({"error": "Account already exists"}), 409

    customer = Customer(
        name=data["name"],
        email=data["email"].lower(),
        password=generate_password_hash(data["password"]),
        phone=data.get("phone", "")
    )
    db.session.add(customer)
    db.session.commit()

    return jsonify({"message": "Account created successfully"}), 201


@app.route("/customer/login", methods=["POST"])
def customer_login():
    data = request.get_json(silent=True) or {}
    customer = Customer.query.filter_by(email=data.get("email", "").lower()).first()

    if not customer or not check_password_hash(customer.password, data.get("password", "")):
        return jsonify({"error": "Invalid email or password"}), 401

    if not customer.active:
        return jsonify({"error": "Account is inactive"}), 403

    session["customer_id"] = customer.id
    return jsonify({"id": customer.id, "name": customer.name, "email": customer.email, "wallet_points": customer.wallet_points or 0})


@app.route("/customer/me", methods=["GET"])
def current_customer():
    customer_id = session.get("customer_id")
    customer = db.session.get(Customer, customer_id) if customer_id else None
    if not customer:
        return jsonify({"customer": None})
    return jsonify({"customer": {"id": customer.id, "name": customer.name, "email": customer.email, "wallet_points": customer.wallet_points or 0}})


@app.route("/customer/logout", methods=["POST"])
def customer_logout():
    session.pop("customer_id", None)
    return jsonify({"message": "Logged out"})


# -------------------------------
# CUSTOMER CHECKOUT
# -------------------------------

def coupon_discount(code, subtotal):
    code = str(code or "").strip().upper()
    subtotal = max(0, float(subtotal or 0))
    saved_coupon = Coupon.query.filter_by(code=code, active=True).first() if code else None
    if saved_coupon:
        if subtotal < saved_coupon.minimum_order:
            return 0, None
        if saved_coupon.discount_type == "fixed":
            discount = saved_coupon.discount_value
        else:
            discount = subtotal * saved_coupon.discount_value / 100
        if saved_coupon.max_discount > 0:
            discount = min(discount, saved_coupon.max_discount)
        return min(round(discount, 2), subtotal), f"Coupon {code} applied"
    if code == "FRESH10":
        return min(round(subtotal * 0.10, 2), 100), "10% off, up to ₹100"
    if code == "GREEN50" and subtotal >= 500:
        return 50, "₹50 off orders of ₹500 or more"
    return 0, None


@app.route("/coupons/validate", methods=["POST"])
def validate_coupon():
    data = request.get_json(silent=True) or {}
    try:
        subtotal = float(data.get("subtotal", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid subtotal"}), 400
    if subtotal < 0:
        return jsonify({"error": "Invalid subtotal"}), 400
    code = str(data.get("code", "")).strip().upper()
    discount, description = coupon_discount(code, subtotal)
    if description is None:
        return jsonify({"error": "Coupon is invalid or the minimum order is not met"}), 400
    return jsonify({"code": code, "discount": discount, "description": description})

@app.route("/orders", methods=["POST"])
def create_order():
    data = request.get_json(silent=True) or {}
    customer_id = session.get("customer_id")
    address = data.get("delivery_address")
    delivery_type = data.get("delivery_type", "standard")
    payment_method = str(data.get("payment_method", "cod")).lower()
    coupon_code = str(data.get("coupon_code", "")).strip().upper()
    fast_delivery_fee = 50.0

    if not customer_id:
        return jsonify({"error": "Please log in before checkout"}), 401
    customer = db.session.get(Customer, customer_id)
    if not customer or not customer.active:
        return jsonify(error="Please log in before checkout"), 401
    if not isinstance(address, str) or not 5 <= len(address.strip()) <= 250:
        return jsonify(error="Enter your full delivery address"), 400
    if delivery_type not in ("standard", "fast") or payment_method not in ("cod","upi","qr","card"):
        return jsonify(error="Invalid checkout options"), 400
    if payment_method != "cod" and not online_ready():
        return jsonify(error="Cashfree is not active. Choose cash on delivery."), 503
    phone = str(data.get("phone","")).strip()
    if not re.fullmatch(r"[6-9][0-9]{9}",phone):
        return jsonify(error="Enter a 10-digit mobile number"), 400
    lines = data.get("items")
    if not isinstance(lines,list) or not 1 <= len(lines) <= 100:
        return jsonify(error="Check your cart"), 400
    subtotal = 0
    details = [phone]
    for line in lines:
        if not isinstance(line,dict) or any(type(line.get(k)) is not int for k in ("id","quantity","weightGrams")):
            return jsonify(error="Invalid cart item"), 400
        grams, qty = line["weightGrams"], line["quantity"]
        product = db.session.get(Vegetable,line["id"]) if 0 < line["id"] < 2147483648 else None
        if not product or not product.stock or product.stock < 0 or grams not in (250,500,1000,2000) or not 1 <= qty <= 100:
            return jsonify(error="Check product availability and quantities"), 400
        override = db.session.get(PackPrice, (product.id, grams))
        unit_paise = override.paise if override else math.floor(round(product.price * grams / 10, 6) + 0.5)
        subtotal += unit_paise * qty
        details.append(f"{product.name} {grams}g x {qty}")
    subtotal /= 100
    if subtotal <= 0 or data.get("total_amount") != round(subtotal,2):
        return jsonify(error="Prices changed. Refresh your cart."), 409
    discount_amount, coupon_description = coupon_discount(coupon_code, subtotal) if coupon_code else (0, None)
    if coupon_code and coupon_description is None:
        return jsonify({"error": "Coupon is invalid or the minimum order is not met"}), 400
    delivery_fee = fast_delivery_fee if delivery_type == "fast" else 0.0
    delivery_slot = str(data.get("delivery_slot", "asap"))
    allowed_slots = {"asap", "today-evening", "tomorrow-morning"}
    if delivery_slot not in allowed_slots:
        return jsonify({"error": "Invalid delivery slot"}), 400
    if delivery_slot == "today-evening":
        estimated_delivery = "Today, 6-8 PM"
    elif delivery_slot == "tomorrow-morning":
        estimated_delivery = "Tomorrow, 8-10 AM"
    elif delivery_type == "fast":
        location = session.get("delivery_location") or {}
        try:
            latitude = float(location.get("latitude"))
            longitude = float(location.get("longitude"))
            store_latitude = float(os.getenv("STORE_LATITUDE", "21.1458"))
            store_longitude = float(os.getenv("STORE_LONGITUDE", "79.0882"))
            latitude_delta = math.radians(latitude - store_latitude)
            longitude_delta = math.radians(longitude - store_longitude)
            a = math.sin(latitude_delta / 2) ** 2 + math.cos(math.radians(store_latitude)) * math.cos(math.radians(latitude)) * math.sin(longitude_delta / 2) ** 2
            nearby = 6371 * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)) <= 5
        except (TypeError, ValueError):
            nearby = False
        estimated_delivery = "10-20 minutes" if nearby else "30-60 minutes"
    else:
        estimated_delivery = "1-2 days"
    reward_points_earned = int(max(0, subtotal - discount_amount) // 100)
    fields = dict(
        items=" | ".join(details),
        customer_id=customer_id,
        total_amount=max(0, subtotal - discount_amount) + delivery_fee,
        delivery_address=address,
        delivery_type=delivery_type,
        delivery_fee=delivery_fee,
        estimated_delivery=estimated_delivery,
        payment_method=payment_method,
        coupon_code=coupon_code or None,
        discount_amount=discount_amount,
        delivery_slot=delivery_slot,
        reward_points_earned=reward_points_earned,
    )
    fields["total_amount"] = round(fields["total_amount"],2)
    if data.get("payable") != fields["total_amount"]:
        return jsonify(error="Order total changed. Review your cart."), 409
    if payment_method != "cod":
        ref = "fb_" + uuid.uuid4().hex
        payment = Payment(id=ref, payload=fields, customer_id=customer_id)
        db.session.add(payment)
        db.session.commit()
        try:
            result = gateway("", {"order_id":ref,"order_amount":fields["total_amount"],
                "order_currency":"INR","customer_details":{"customer_id":str(customer_id),"customer_phone":phone}})
            return jsonify(ref=ref, payment_session_id=result["payment_session_id"])
        except (OSError, ValueError, KeyError):
            return jsonify(error="Cashfree could not start checkout. Please try again."), 502
    customer.wallet_points = (customer.wallet_points or 0) + reward_points_earned
    order = Order(**fields)
    db.session.add(order)
    db.session.commit()

    return jsonify({
        "id": order.id,
        "message": "Order placed successfully",
        "total_amount": order.total_amount,
        "delivery_type": order.delivery_type,
        "delivery_fee": order.delivery_fee,
        "estimated_delivery": order.estimated_delivery,
        "payment_method": order.payment_method,
        "discount_amount": order.discount_amount,
        "delivery_slot": order.delivery_slot,
        "reward_points_earned": order.reward_points_earned,
    }), 201


@app.route("/delivery-location", methods=["GET", "POST"])
def delivery_location():
    if request.method == "GET":
        location = session.get("delivery_location")
        return jsonify(location or {})

    data = request.get_json(silent=True) or {}
    address = str(data.get("address", "")).strip()
    pincode = str(data.get("pincode", "")).strip()
    if not address:
        return jsonify({"error": "Address is required"}), 400
    if pincode and (not pincode.isdigit() or len(pincode) != 6):
        return jsonify({"error": "Pincode must be 6 digits"}), 400

    location = {
        "address": address,
        "pincode": pincode,
        "latitude": data.get("latitude"),
        "longitude": data.get("longitude"),
    }
    session["delivery_location"] = location
    return jsonify(location)


@app.route("/locations/pincode/<pincode>", methods=["GET"])
def lookup_pincode(pincode):
    pincode = re.sub(r"\D", "", pincode)
    record = INDIA_PINCODE_DATA.get(pincode)
    if not record:
        return jsonify({"error": "Pincode not found"}), 404

    districts = record.get("districts", [])
    district_names = sorted({
        district.get("district")
        for district in districts
        if district.get("district")
    })
    block_names = sorted({
        block
        for district in districts
        for block in district.get("blocks", [])
        if block
    })
    return jsonify({
        "pincode": pincode,
        "state": record.get("state"),
        "districts": district_names,
        "blocks": block_names,
    })


@app.route("/locations/search", methods=["GET"])
def search_locations():
    query = re.sub(r"\s+", " ", request.args.get("q", "").strip()).lower()
    if len(query) < 2:
        return jsonify([])

    results = []
    for pincode, record in INDIA_PINCODE_DATA.items():
        state = str(record.get("state", "")).lower()
        districts = record.get("districts", [])
        area_names = [state]
        for district in districts:
            if district.get("district"):
                area_names.append(str(district["district"]))
            area_names.extend(str(block) for block in district.get("blocks", []) if block)

        if query in pincode or any(query in str(area).lower() for area in area_names):
            areas = sorted({
                str(area)
                for area in area_names[1:]
                if area
            })
            results.append({
                "pincode": pincode,
                "state": record.get("state"),
                "districts": areas[:3],
                "areas": areas[:12],
            })
            if len(results) >= 12:
                break
    return jsonify(results)


@app.route("/locations/pincode/<pincode>/areas", methods=["GET"])
def lookup_pincode_areas(pincode):
    pincode = re.sub(r"\D", "", pincode)
    if len(pincode) != 6:
        return jsonify({"error": "Invalid pincode"}), 400

    try:
        request_object = urllib.request.Request(
            f"https://api.postalpincode.in/pincode/{pincode}",
            headers={"User-Agent": "FreshBasket-Location/1.0 (local development)"}
        )
        with urllib.request.urlopen(request_object, timeout=12) as response:
            postal_result = json.loads(response.read().decode("utf-8"))
        if not postal_result or postal_result[0].get("Status") != "Success":
            raise ValueError("Pincode lookup failed")

        areas = sorted({
            str(post_office.get("Name", "")).strip()
            for post_office in postal_result[0].get("PostOffice", [])
            if post_office.get("Name")
        })
        return jsonify({"pincode": pincode, "areas": areas})
    except Exception:
        record = INDIA_PINCODE_DATA.get(pincode, {})
        districts = record.get("districts", [])
        fallback = sorted({
            str(block)
            for district in districts
            for block in district.get("blocks", [])
            if block
        })
        return jsonify({"pincode": pincode, "areas": fallback})


@app.route("/locations/reverse-geocode", methods=["GET"])
def reverse_geocode():
    latitude = request.args.get("lat", "")
    longitude = request.args.get("lon", "")
    try:
        latitude_value = float(latitude)
        longitude_value = float(longitude)
    except ValueError:
        return jsonify({"error": "Invalid coordinates"}), 400

    if not (-90 <= latitude_value <= 90 and -180 <= longitude_value <= 180):
        return jsonify({"error": "Invalid coordinates"}), 400

    query = urllib.parse.urlencode({
        "lat": latitude_value,
        "lon": longitude_value,
        "format": "jsonv2",
        "addressdetails": 1,
    })
    url = "https://nominatim.openstreetmap.org/reverse?" + query
    request_object = urllib.request.Request(
        url,
        headers={"User-Agent": "FreshBasket-Location/1.0 (local development)"}
    )
    try:
        with urllib.request.urlopen(request_object, timeout=10) as response:
            result = json.loads(response.read().decode("utf-8"))
    except Exception:
        # Location permission and delivery estimates should remain usable even
        # when the public geocoding service is rate limited or unreachable.
        return jsonify({
            "address": f"Current location ({latitude_value:.4f}, {longitude_value:.4f})",
            "display_name": "",
            "pincode": "",
            "latitude": latitude_value,
            "longitude": longitude_value,
            "fallback": True,
        })

    address = result.get("address", {})
    pincode = str(address.get("postcode", "")).strip()
    pincode = re.sub(r"\D", "", pincode)[:6]
    locality = (
        address.get("house_number"),
        address.get("road"),
        address.get("neighbourhood"),
        address.get("suburb"),
        address.get("city_district"),
        address.get("city"),
        address.get("town"),
        address.get("village"),
    )
    address_parts = []
    for part in locality:
        if part and part not in address_parts:
            address_parts.append(part)

    return jsonify({
        "address": ", ".join(address_parts) or result.get("display_name", ""),
        "display_name": result.get("display_name", ""),
        "pincode": pincode,
        "latitude": latitude_value,
        "longitude": longitude_value,
    })


@app.route("/delivery/eta", methods=["GET"])
def delivery_eta():
    try:
        latitude = float(request.args.get("lat", ""))
        longitude = float(request.args.get("lon", ""))
    except (TypeError, ValueError):
        return jsonify({"error": "Latitude and longitude are required"}), 400

    store_latitude = float(os.getenv("STORE_LATITUDE", "21.1458"))
    store_longitude = float(os.getenv("STORE_LONGITUDE", "79.0882"))

    distance_km = None
    road_duration_minutes = None
    routing_source = "straight-line"
    route_url = (
        "https://router.project-osrm.org/route/v1/driving/"
        f"{store_longitude},{store_latitude};{longitude},{latitude}"
        "?overview=false&steps=false"
    )
    try:
        route_request = urllib.request.Request(
            route_url,
            headers={"User-Agent": "FreshBasket-Location/1.0 (local development)"}
        )
        with urllib.request.urlopen(route_request, timeout=12) as response:
            route_result = json.loads(response.read().decode("utf-8"))
        if route_result.get("code") == "Ok" and route_result.get("routes"):
            route = route_result["routes"][0]
            distance_km = round(route["distance"] / 1000, 1)
            road_duration_minutes = route["duration"] / 60
            routing_source = "road"
    except Exception:
        pass

    if distance_km is None:
        def to_radians(value):
            return value * math.pi / 180

        latitude_delta = to_radians(latitude - store_latitude)
        longitude_delta = to_radians(longitude - store_longitude)
        a = (
            math.sin(latitude_delta / 2) ** 2
            + math.cos(to_radians(store_latitude))
            * math.cos(to_radians(latitude))
            * math.sin(longitude_delta / 2) ** 2
        )
        distance_km = round(6371 * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)

    if road_duration_minutes is None:
        travel_minutes = 15 + (distance_km / 25 * 60)
    else:
        travel_minutes = 15 + road_duration_minutes
    if distance_km <= 5:
        fast_low, fast_high = 10, 20
    else:
        fast_low = max(30, int(math.floor(travel_minutes / 15) * 15))
        fast_high = max(fast_low + 15, int(math.ceil(travel_minutes / 15) * 15))

    if distance_km <= 20:
        standard = "Same day - 1 day"
    elif distance_km <= 150:
        standard = "1-2 days"
    elif distance_km <= 500:
        standard = "2-3 days"
    else:
        standard = "3-5 days"

    if distance_km <= 80:
        fast_available = True
    else:
        fast_available = False

    return jsonify({
        "distance_km": distance_km,
        "fast_available": fast_available,
        "fast_eta": f"{fast_low}-{fast_high} minutes" if fast_available else "Not available",
        "standard_eta": standard,
        "routing_source": routing_source,
    })


@app.get("/payments/config")
def payment_config():
    return jsonify(available=online_ready())

@app.post("/payments/<ref>/verify")
def confirm_payment(ref):
    payment = db.session.get(Payment,ref)
    if not payment or payment.customer_id != session.get("customer_id"):
        return jsonify(error="Payment not found"), 404
    order = verify_payment(payment)
    if not order:
        return jsonify(error="Payment not confirmed. Check status again before paying again."), 409
    return jsonify(id=order.id, estimated_delivery=order.estimated_delivery)

# RUN SERVER

if __name__ == "__main__":

    app.run(host="0.0.0.0", port=5000, debug=False)
