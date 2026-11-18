function export_project_datasets_matlab(datasetRoot, isetRoot, pngRoot, uniformRoot)
% Export selected ISET MAT scenes with MATLAB/ISETCam, then center-crop.
% Usage: export_project_datasets_matlab(datasetRoot, isetRoot)
% datasetRoot is the repository datasets/ directory; [] resolves it from this script.
% Requires ISETCam and MATLAB Image Processing Toolbox (imresize).
% Default exports are 512x512 crops in project-datasets-png/{camera-captured,rendered}.
% Optional third argument pngRoot saves additional native-size exports elsewhere.
% Uses ISETCam sceneShowImage(scene,-1,1): standard sRGB rendering, gamma=1.
% This is the same rendering routine used by the ISETCam viewer/exporter,
% with explicit arguments so GUI settings cannot change the export.
% IMPORTANT: ISETCam standard rendering normalizes each image by max(XYZ).
% It does NOT preserve absolute scene luminance across different images.
% Crops use proportional bicubic resizing (antialiasing enabled), followed
% by a centered 512-by-512 crop. No borders or aspect-ratio stretching.
% Excludes FruitPlatter (undersized), museum1/museum2 (AI output moderation),
% and night8 (shadow-detail loss), giving 60 camera images and 63 rendered images.
% Outputs include provenance/settings in embedded PNG Description metadata.
% Existing destination files cause an error; export to empty folders.

if nargin < 1 || isempty(datasetRoot)
    datasetRoot = fileparts(fileparts(mfilename('fullpath')));
end
if nargin < 2 || isempty(isetRoot)
    error('Supply the path to the installed ISETCam toolbox.');
end
if nargin < 3
    pngRoot = ''; % Native-size PNG export is optional.
end
if nargin < 4 || isempty(uniformRoot)
    uniformRoot = fullfile(datasetRoot, 'project-datasets-png');
end
addpath(genpath(isetRoot));
assert(exist('sceneShowImage','file') == 2, 'ISETCam is not available.');
assert(exist('imresize','file') == 2, 'Image Processing Toolbox imresize is required.');
ieInitSession;
categories = {'camera-captured', 'rendered'};
inputRoot = fullfile(datasetRoot,'project-datasets');
excluded = {'multispectral2__FruitPlatter.mat', 'hdr__museum1.mat', 'hdr__museum2.mat', 'hdr__night8.mat'};
jobs = struct('source',{},'relative',{},'output',{},'uniform',{});
for c = 1:numel(categories)
    category = categories{c};
    files = dir(fullfile(inputRoot,category,'*.mat'));
    [~, order] = sort({files.name}); files = files(order);
    for k = 1:numel(files)
        if strcmp(category,'camera-captured') && ismember(files(k).name,excluded)
            continue;
        end
        [~,stem] = fileparts(files(k).name);
        job.source = fullfile(files(k).folder,files(k).name);
        job.relative = [category '/' files(k).name];
        job.output = '';
        if ~isempty(pngRoot), job.output = fullfile(pngRoot,category,[stem '.png']); end
        job.uniform = fullfile(uniformRoot,category,[stem '.png']);
        assert((isempty(job.output) || ~isfile(job.output)) && ~isfile(job.uniform),'Destination already exists: %s',stem);
        jobs(end+1) = job; %#ok<AGROW>
    end
end
assert(numel(jobs)==123,'Expected 123 selected images after exclusions (60 camera + 63 rendered); found %d.',numel(jobs));
for c = 1:numel(categories)
    if ~isempty(pngRoot), mkdir(fullfile(pngRoot,categories{c})); end
    mkdir(fullfile(uniformRoot,categories{c}));
end
for k = 1:numel(jobs)
    job = jobs(k);
    scene = sceneFromFile(job.source,'multispectral');
    rgb = sceneShowImage(scene,-1,1);
    assert(ndims(rgb)==3 && size(rgb,3)==3 && all(isfinite(rgb(:))), 'Invalid RGB output: %s',job.source);
    rgb8 = uint8(round(255*min(max(rgb,0),1)));
    metadata = struct('source',job.relative,'exporter','MATLAB + ISETCam', ...
        'matlab_version',version,'render_function','sceneShowImage(scene,-1,1)', ...
        'render_mode','standard sRGB','gamma',1,'normalization','per-image maximum XYZ', ...
        'source_size',[size(rgb8,2),size(rgb8,1)],'bit_depth',8);
    if ~isempty(job.output), imwrite(rgb8,job.output,'png','Description',jsonencode(metadata)); end

    factor = 512/min(size(rgb8,1),size(rgb8,2));
    newSize = max([512 512],ceil([size(rgb8,1),size(rgb8,2)]*factor));
    resized = imresize(rgb8,newSize,'bicubic','Antialiasing',true);
    top = floor((size(resized,1)-512)/2)+1;
    left = floor((size(resized,2)-512)/2)+1;
    cropped = resized(top:top+511,left:left+511,:);
    metadata.crop = struct('method','proportional bicubic resize then center crop', ...
        'resize_size',[newSize(2),newSize(1)],'crop_origin_1based',[left,top], ...
        'output_size',[512,512]);
    imwrite(cropped,job.uniform,'png','Description',jsonencode(metadata));
    fprintf('[%d/%d] %s: %dx%d -> 512x512\n', k,numel(jobs),job.relative,size(rgb8,2),size(rgb8,1));
    clear scene rgb rgb8 resized cropped;
end
fprintf('MATLAB export complete: %d uniform PNGs.\n',numel(jobs));
end
