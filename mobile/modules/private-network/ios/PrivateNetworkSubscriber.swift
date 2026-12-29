import ExpoModulesCore
import UIKit

/// iOS writes API responses and their Authorization header to Library/Caches/<bundle id>/Cache.db, even when the
/// server answers "no-store". Runs before React Native starts, so its first request already uses no cache.
public class PrivateNetworkSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, willFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    let files = FileManager.default
    if let bundle = Bundle.main.bundleIdentifier, let caches = files.urls(for: .cachesDirectory, in: .userDomainMask).first {
      let folder = caches.appendingPathComponent(bundle)
      for name in ["Cache.db", "Cache.db-wal", "Cache.db-shm", "fsCachedData"] {
        try? files.removeItem(at: folder.appendingPathComponent(name))
      }
    }
    URLCache.shared = URLCache(memoryCapacity: 0, diskCapacity: 0)
    return true
  }
}
