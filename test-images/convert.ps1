Add-Type -AssemblyName System.Drawing

$names = @("pet", "person", "object", "landscape")
foreach ($name in $names) {
    $inPath = (Resolve-Path "test-images/$name.jpg").Path
    $outPath = (Join-Path (Resolve-Path "test-images").Path "$name.rgba")
    $bmp = [System.Drawing.Bitmap]::FromFile($inPath)
    $w = [int]$bmp.Width
    $h = [int]$bmp.Height
    $rect = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
    $bmpData = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $bytes = New-Object byte[] ($w * $h * 4)
    [System.Runtime.InteropServices.Marshal]::Copy($bmpData.Scan0, $bytes, 0, $bytes.Length)
    $bmp.UnlockBits($bmpData)
    $bmp.Dispose()

    # Convert BGRA to RGBA
    for ($i = 0; $i -lt $bytes.Length; $i += 4) {
        $b = $bytes[$i]
        $r = $bytes[$i+2]
        $bytes[$i] = $r
        $bytes[$i+2] = $b
    }

    $fs = [System.IO.File]::Create($outPath)
    $wBytes = [System.BitConverter]::GetBytes([int]$w)
    $hBytes = [System.BitConverter]::GetBytes([int]$h)
    $fs.Write($wBytes, 0, 4)
    $fs.Write($hBytes, 0, 4)
    $fs.Write($bytes, 0, $bytes.Length)
    $fs.Close()
    Write-Output "Converted ${name}: ${w}x${h}, total bytes: $($bytes.Length)"
}
