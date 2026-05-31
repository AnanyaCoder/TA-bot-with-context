"""
Store package — exposes a singleton JsonStore instance.
"""

from store.json_store import JsonStore
from core.config_loader import cfg

store = JsonStore(cfg.storage.versioned_store_dir)
