Add-Type -AssemblyName System.Drawing

$holdoutImages = @(
  @{
    name = "holdout_corgi"
    url = "https://images.unsplash.com/photo-1612536057832-2ff7ead58194?w=320&auto=format&fit=crop&q=80" # Corgi outdoors
  },
  @{
    name = "holdout_tabby_cat"
    url = "https://images.unsplash.com/photo-1574158622682-e40e69881006?w=320&auto=format&fit=crop&q=80" # Tabby cat indoors
  },
  @{
    name = "holdout_man"
    url = "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=320&auto=format&fit=crop&q=80" # Portrait of a man
  },
  @{
    name = "holdout_bicycle"
    url = "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=320&auto=format&fit=crop&q=80" # Bicycle object
  }
)

foreach ($img in $holdoutImages) {
  $jpgPath = "test-images/$($img.name).jpg"
  $rgbaPath = "test-images/$($img.name).rgba"
  Write-Output "Downloading $($img.name)..."
  try {
    Invoke-WebRequest -Uri $img.url -OutFile $jpgPath -UserAgent "PawHealth-Holdout/1.0" -TimeoutSec 15
    $bmp = [System.Drawing.Bitmap]::FromFile((Resolve-Path $jpgPath).Path)
    $w = $bmp.Width
    $h = $bmp.Height
    Write-Output "Downloaded $($img.name): ${w}x${h}"
    
    $bytes = New-Object byte[] ($w * $h * 4)
    $idx = 0
    for ($y = 0; $y -lt $h; $y++) {
      for ($x = 0; $x -lt $w; $x++) {
        $pixel = $bmp.GetPixel($x, $y)
        $bytes[$idx] = $pixel.R
        $bytes[$idx + 1] = $pixel.G
        $bytes[$idx + 2] = $pixel.B
        $bytes[$idx + 3] = $pixel.A
        $idx += 4
      }
    }
    $bmp.Dispose()
    [System.IO.File]::WriteAllBytes((Resolve-Path .).Path + "/$rgbaPath", $bytes)
    Write-Output "Wrote $rgbaPath ($w x $h)"
  } catch {
    Write-Output "Failed on $($img.name): $_"
  }
}
