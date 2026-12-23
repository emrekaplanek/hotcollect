Pod::Spec.new do |s|
  s.name           = 'PrivateNetwork'
  s.version        = '1.0.0'
  s.summary        = 'Keeps API responses off the disk'
  s.author         = 'HotCollect'
  s.homepage       = 'https://github.com/expo/expo'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files   = '**/*.swift'
end
