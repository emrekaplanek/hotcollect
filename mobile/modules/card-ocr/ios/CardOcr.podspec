Pod::Spec.new do |s|
  s.name           = 'CardOcr'
  s.version        = '1.0.0'
  s.summary        = 'On-device card text reading with Apple Vision'
  s.author         = 'HotCollect'
  s.homepage       = 'https://github.com/expo/expo'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'Vision', 'CoreGraphics', 'ImageIO'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files   = '**/*.swift'
end
