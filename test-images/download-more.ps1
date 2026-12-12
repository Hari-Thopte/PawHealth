Add-Type -AssemblyName System.Drawing

$testImages = @(
  @{
    name = "dark_pet"
    url = "https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=320&auto=format&fit=crop&q=80" # Beagle / brown-dark dog
  },
  @{
    name = "black_cat"
    url = "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=320&auto=format&fit=crop&q=80" # Cat looking up
  },
  @{
    name = "dark_dog"
    url = "https://images.unsplash.com/photo-1552053831-71594a27632d?w=320&auto=format&fit=crop&q=80" # Golden/dark dog outdoor
  },
  @{
    name = "indoor_pet"
    url = "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=320&auto=format&fit=crop&q=80" # Dog lying on indoor floor/mat
  },
  @{
    name = "pet_with_person"
    url = "https://images.unsplash.com/photo-1534361960057-19889db9621e?w=320&auto=format&fit=crop&q=80" # Owner with dog together
  },
  @{
    name = "indoor_room"
    url = "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=320&auto=format&fit=crop&q=80" # Cluttered indoor living room / furniture (no pet)
  }
)

foreach ($img in $testImages) {
  $jpgPath = "test-images/$($img.name).jpg"
  $rgbaPath = "test-images/$($img.name).rgba"
  Write-Output "Downloading $($img.name)..."
  try {
    Invoke-WebRequest -Uri $img.url -OutFile $jpgPath -UserAgent "PawHealth-Test/1.0" -TimeoutSec 15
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
    Write-Output "Wrote $rgbaPath ($($bytes.Length) bytes)"
  } catch {
    Write-Output "Failed on $($img.name): $_"
  }
}
