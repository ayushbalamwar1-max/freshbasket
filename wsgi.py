import threading
from public_preview import app, reconcile

threading.Thread(target=reconcile, daemon=True).start()
