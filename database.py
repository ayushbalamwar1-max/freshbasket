from datetime import datetime

from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


# Admin Table
class Admin(db.Model):

    id = db.Column(db.Integer, primary_key=True)

    username = db.Column(db.String(100), unique=True)

    password = db.Column(db.String(255))


# Vegetable Table
class Vegetable(db.Model):

    id = db.Column(db.Integer, primary_key=True)

    name = db.Column(db.String(100))

    category = db.Column(db.String(100))

    price = db.Column(db.Float)

    stock = db.Column(db.Integer)

    description = db.Column(db.String(255))


# Customer Table
class Customer(db.Model):

    id = db.Column(db.Integer, primary_key=True)

    name = db.Column(db.String(100))

    email = db.Column(db.String(100), unique=True)

    password = db.Column(db.String(255))

    phone = db.Column(db.String(20))

    wallet_points = db.Column(db.Integer, default=0, nullable=False)

    active = db.Column(db.Boolean, default=True)


# Orders Table
class Order(db.Model):
    items = db.Column(db.Text)

    id = db.Column(db.Integer, primary_key=True)

    customer_id = db.Column(db.Integer)

    total_amount = db.Column(db.Float)

    status = db.Column(
        db.String(50),
        default="Pending"
    )

    delivery_address = db.Column(db.String(255))

    delivery_type = db.Column(db.String(20), default="standard")

    delivery_fee = db.Column(db.Float, default=0)

    estimated_delivery = db.Column(db.String(50))
    payment_method = db.Column(db.String(20), default="cod")
    coupon_code = db.Column(db.String(32))
    discount_amount = db.Column(db.Float, default=0)
    delivery_slot = db.Column(db.String(32), default="asap")
    reward_points_earned = db.Column(db.Integer, default=0)
    delivery_partner = db.Column(db.String(120), default="")
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)


class Coupon(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(32), unique=True, nullable=False)
    discount_type = db.Column(db.String(16), default="percent", nullable=False)
    discount_value = db.Column(db.Float, nullable=False)
    minimum_order = db.Column(db.Float, default=0, nullable=False)
    max_discount = db.Column(db.Float, default=0, nullable=False)
    active = db.Column(db.Boolean, default=True, nullable=False)


class Review(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    vegetable_id = db.Column(db.Integer, nullable=False, index=True)
    customer_id = db.Column(db.Integer, nullable=False, index=True)
    rating = db.Column(db.Integer, nullable=False)
    comment = db.Column(db.String(500), default="")
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
